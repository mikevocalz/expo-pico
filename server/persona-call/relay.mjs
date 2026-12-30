/**
 * Persona-call session relay — the server half of Experience 04.
 *
 * Follows the Evolve consultation-avatar pattern, minus healthcare:
 *   POST /sessions        → Fishjam room + guest peer + agent peer
 *   WS  /control/:id      → persona PCM out (binary) + call control (JSON)
 *   DELETE /sessions/:id  → room + upstream cleanup, allSettled
 *   GET  /health          → liveness
 *
 * Credential ownership: FISHJAM_APP_ID + FISHJAM_API_KEY and GOOGLE_GEMINI
 * never leave this process. The app receives only a short-lived peerToken
 * and the control-socket URL.
 *
 * Media path: the guest's mic arrives as a room track; the agent peer
 * (`createAgent`, subscribeMode auto, pcm16/16 kHz out) hands its PCM to
 * Gemini Live. Gemini's 24 kHz native audio goes to the client over the
 * control socket for spatialized playback — NOT back into the room by
 * default, so the client has exactly one playback path (set
 * PUBLISH_PERSONA_TRACK=true to also publish a room track).
 *
 * Run: bun relay.mjs   (needs .env — see .env.example)
 */

import { FishjamClient } from '@fishjam-cloud/js-server-sdk';
import { GoogleGenAI, Modality } from '@google/genai';

const {
  FISHJAM_URL = 'https://fishjam.io',
  FISHJAM_APP_ID,
  FISHJAM_API_KEY,
  GOOGLE_GEMINI,
  GEMINI_LIVE_MODEL = 'gemini-3.8-live',
  GEMINI_VOICE = 'Aoede',
  PERSONA_SYSTEM = [
    'You are having a relaxed, friendly conversation with the user in a',
    'spatial video call. Speak naturally — short turns, real pauses,',
    'follow-up questions, laughter when something is funny. Do not sound',
    'like an assistant or a script; sound like a person on a call.',
  ].join(' '),
  PUBLISH_PERSONA_TRACK = '',
  PORT = '8788',
  RELAY_TOKEN = '',
  // Ephemeral Live tokens ("AQ.…") only work on the v1alpha API surface;
  // a standard AI Studio key also works on v1beta.
  GEMINI_API_VERSION = 'v1alpha',
} = process.env;

if (!FISHJAM_APP_ID || !FISHJAM_API_KEY || !GOOGLE_GEMINI) {
  console.error('[relay] missing env: need FISHJAM_APP_ID, FISHJAM_API_KEY, GOOGLE_GEMINI');
  process.exit(1);
}

const client = new FishjamClient({ fishjamId: FISHJAM_APP_ID, managementToken: FISHJAM_API_KEY });
const ai = new GoogleGenAI({ apiKey: GOOGLE_GEMINI, httpOptions: { apiVersion: GEMINI_API_VERSION } });
const joinUrl = `${FISHJAM_URL.replace(/^http/, 'ws')}/api/v1/connect/${FISHJAM_APP_ID}`;
const publishPersona = PUBLISH_PERSONA_TRACK === 'true';
const { timingSafeEqual } = await import('node:crypto');

const authed = (req) => {
  if (!RELAY_TOKEN) return true; // local dev: no token configured, no check
  const got = req.headers.get('authorization') ?? '';
  const want = `Bearer ${RELAY_TOKEN}`;
  const a = Buffer.from(got);
  const b = Buffer.from(want);
  return a.length === b.length && timingSafeEqual(a, b);
};

/** One active call: room, agent, Gemini session and the control socket. */
const sessions = new Map();

async function startSession(name) {
  const room = await client.createRoom({ maxPeers: 2 });
  const id = room.id;
  const sockets = new Set();
  const state = { room, agent: null, gemini: null, personaTrack: null, sockets, closed: false };
  sessions.set(id, state);

  const toClient = (msg) => {
    for (const ws of sockets) {
      try {
        ws.send(typeof msg === 'string' ? msg : JSON.stringify(msg));
      } catch {
        /* dropped socket */
      }
    }
  };
  const pcmToClient = (bytes) => {
    for (const ws of sockets) {
      try {
        ws.send(bytes);
      } catch {
        /* dropped socket */
      }
    }
  };

  try {
    // Gemini Live upstream first, so her side of the room exists before
    // the guest can join — Evolve's delayed-admission ordering.
    state.gemini = await ai.live.connect({
      model: GEMINI_LIVE_MODEL,
      config: {
        responseModalities: [Modality.AUDIO],
        systemInstruction: PERSONA_SYSTEM,
        speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: GEMINI_VOICE } } },
      },
      callbacks: {
        onmessage: (msg) => {
          const parts = msg?.serverContent?.interrupted;
          if (parts) {
            // Gemini flagged barge-in — the client flushes playback on it.
            toClient({ type: 'interrupt' });
            toClient({ type: 'ai', state: 'listening' });
          }
          const data = msg?.data ?? msg?.serverContent?.modelTurn?.parts ?? [];
          const chunks = Array.isArray(data) ? data : [data];
          for (const part of chunks) {
            const b64 = part?.inlineData?.data ?? part?.data;
            if (!b64) continue;
            const bytes = Buffer.from(b64, 'base64');
            pcmToClient(new Uint8Array(bytes));
            if (publishPersona && state.personaTrack) {
              try {
                state.agent?.sendData(state.personaTrack.id, new Uint8Array(bytes));
              } catch {
                /* agent gone */
              }
            }
          }
          if (msg?.serverContent?.turnComplete) toClient({ type: 'ai', state: 'listening' });
          else if (chunks.length) toClient({ type: 'ai', state: 'speaking' });
        },
        onerror: (e) => toClient({ type: 'ai', state: 'idle', error: String(e?.message ?? e) }),
        onclose: () => toClient({ type: 'ai', state: 'offline' }),
      },
    });

    const { agent, peer: personaPeer } = await client.createAgent(
      id,
      {
        // What the agent HEARS from the room — Gemini wants 16 kHz pcm16.
        output: { audioFormat: 'pcm16', audioSampleRate: 16000 },
        subscribeMode: 'auto',
      },
      {}
    );
    state.agent = agent;
    state.personaPeerId = personaPeer.id;
    agent.on('trackData', ({ data }) => {
      // Guest mic PCM → Gemini realtime input.
      try {
        state.gemini?.sendRealtimeInput({
          audio: { data: Buffer.from(data).toString('base64'), mimeType: 'audio/pcm;rate=16000' },
        });
      } catch {
        /* upstream closed */
      }
    });
    if (publishPersona) {
      state.personaTrack = agent.createTrack({
        encoding: 'pcm16',
        sampleRate: 24000,
        channels: 1,
      });
    }
    await agent.awaitConnected();

    const { peer, peerToken } = await client.createPeer(id, {
      metadata: { name: name || 'Guest' },
    });

    return {
      ticket: {
        url: joinUrl,
        peerToken,
        control: null, // filled in by the HTTP layer, which knows its host
        personaPeerId: personaPeer.id,
      },
      roomId: id,
      peerId: peer.id,
    };
  } catch (e) {
    await closeSession(id);
    throw e;
  }
}

async function closeSession(id) {
  const state = sessions.get(id);
  if (!state || state.closed) return;
  state.closed = true;
  sessions.delete(id);
  for (const ws of state.sockets) {
    try {
      ws.close();
    } catch {
      /* gone */
    }
  }
  await Promise.allSettled([
    Promise.resolve().then(() => state.agent?.disconnect()),
    Promise.resolve().then(() => state.gemini?.close?.()),
    client.deleteRoom(id),
  ]);
}

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });

const server = Bun.serve({
  port: Number(PORT),
  async fetch(req, srv) {
    const url = new URL(req.url);
    const controlMatch = url.pathname.match(/^\/control\/([A-Za-z0-9_-]+)$/);

    if (controlMatch) {
      const id = controlMatch[1];
      const state = sessions.get(id);
      if (!state) return new Response('no such session', { status: 404 });
      if (srv.upgrade(req, { data: { id } })) return;
      return new Response('expected websocket', { status: 400 });
    }

    if (req.method === 'GET' && url.pathname === '/health') {
      return json({ ok: true, sessions: sessions.size });
    }
    if (!authed(req)) return new Response('unauthorized', { status: 401 });

    if (req.method === 'POST' && url.pathname === '/sessions') {
      let name = 'Guest';
      try {
        const body = await req.json();
        if (typeof body?.name === 'string' && body.name.length < 80) name = body.name;
      } catch {
        /* empty body is fine */
      }
      try {
        const { ticket, roomId } = await startSession(name);
        const proto = url.protocol === 'https:' ? 'wss' : 'ws';
        ticket.control = `${proto}://${url.host}/control/${roomId}`;
        return json(ticket, 201);
      } catch (e) {
        return json({ error: String(e?.message ?? e) }, 503);
      }
    }

    const delMatch = url.pathname.match(/^\/sessions\/([A-Za-z0-9_-]+)$/);
    if (req.method === 'DELETE' && delMatch) {
      await closeSession(delMatch[1]);
      return json({ ok: true });
    }

    return new Response('not found', { status: 404 });
  },

  websocket: {
    open(ws) {
      const state = sessions.get(ws.data?.id);
      if (!state) return ws.close();
      state.sockets.add(ws);
      ws.send(JSON.stringify({ type: 'ai', state: 'listening' }));
    },
    message(ws, message) {
      const state = sessions.get(ws.data?.id);
      if (!state || typeof message !== 'string') return;
      let msg;
      try {
        msg = JSON.parse(message);
      } catch {
        return;
      }
      if (msg.type === 'interrupt' && state.personaTrack) {
        // Flush room-side buffer too when publishing is enabled; the
        // client flushes its own playback on the same message.
        try {
          state.agent.interruptTrack(state.personaTrack.id);
        } catch {
          /* track gone */
        }
      }
    },
    close(ws) {
      sessions.get(ws.data?.id)?.sockets.delete(ws);
    },
  },
});

process.on('SIGINT', async () => {
  await Promise.allSettled([...sessions.keys()].map(closeSession));
  server.stop();
  process.exit(0);
});

console.log(`[relay] persona-call session server on :${PORT}`);
console.log(`[relay] fishjam app ${FISHJAM_APP_ID.slice(0, 8)}… · model ${GEMINI_LIVE_MODEL} · voice ${GEMINI_VOICE}`);
