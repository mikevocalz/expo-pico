import { Fragment } from 'react';
import Link from 'next/link';
import acceptance from '@/generated/acceptance.json';
import { pins } from '@/lib/site-data';
import { gitConfig } from '@/lib/shared';
import { StackArt } from './stack-art';

const repoUrl = `https://github.com/${gitConfig.user}/${gitConfig.repo}`;
const dashboardUrl = acceptance.url ?? '/docs';
const cellClass: Record<string, string> = { GREEN: 'g', YELLOW: 'y', RED: 'r' };
const setup = '/docs/persona-call/setup';

// The three ways the example app's persona call runs. The variables are the ones
// example/src/persona-call/env.ts and server/persona-call/relay.mjs read.
const modes: {
  id: string;
  label: string;
  title: string;
  text: string;
  anchor: string;
  path: string[];
  file: string;
  env: [string, string][];
}[] = [
  {
    id: 'gemini',
    label: 'AI avatar, no server',
    title: 'You and an AI avatar, straight to Gemini Live',
    text: 'The headset opens one WebSocket to Gemini Live. Your mic goes up, the avatar’s voice comes back and drives its mouth. For development builds only: the key ships inside the app.',
    anchor: '#you-and-an-ai-avatar-no-server',
    path: ['Your headset', 'Gemini Live'],
    file: 'example/.env',
    env: [
      ['EXPO_PUBLIC_GEMINI_TOKEN', 'AQ.… ephemeral token'],
      ['EXPO_PUBLIC_GEMINI_VOICE', 'Aoede'],
      ['EXPO_PUBLIC_SELF_SPLAT_URL', 'https://…/you.spz'],
      ['EXPO_PUBLIC_PERSONA_SPLAT_URL', 'https://…/avatar.spz'],
    ],
  },
  {
    id: 'relay',
    label: 'AI avatar over Fishjam',
    title: 'You and an AI avatar, through your own relay',
    text: 'A small server creates a Fishjam room, joins an agent peer and talks to Gemini Live. The app only receives a short-lived peer token, so no key is in the build.',
    anchor: '#you-and-an-ai-avatar-over-fishjam',
    path: ['Your headset', 'Fishjam room', 'Relay', 'Gemini Live'],
    file: 'example/.env and server/persona-call/.env',
    env: [
      ['EXPO_PUBLIC_PERSONA_SESSION_URL', 'http://<lan-ip>:8788/sessions'],
      ['FISHJAM_APP_ID', 'server only'],
      ['FISHJAM_API_KEY', 'server only'],
      ['GOOGLE_GEMINI', 'server only'],
      ['PUBLISH_PERSONA_TRACK', 'true to also publish the voice to the room'],
    ],
  },
  {
    id: 'person',
    label: 'Other people',
    title: 'You and up to three people, each heard from their avatar',
    text: 'Up to four headsets in one Fishjam room send each other their tracked head, eyes and hands. Each caller’s voice plays from their own avatar, loaded from their manifest when its host is trusted. The repo has no session server for a call of people only, and none of this has run on a headset yet.',
    anchor: '#you-and-another-person-over-fishjam',
    path: ['Your headset', 'Fishjam room', 'Their headset'],
    file: 'example/.env on each headset',
    env: [
      ['EXPO_PUBLIC_PERSONA_SESSION_URL', 'your two-person session server'],
      ['EXPO_PUBLIC_SELF_SPLAT_URL', 'https://…/you.spz'],
      ['EXPO_PUBLIC_PERSONA_SPLAT_URL', 'https://…/them.spz'],
      ['EXPO_PUBLIC_PERSONA_HANDS_URL', 'https://…/their-hand-rig.bin'],
    ],
  },
];

// Emulator first, then the headset, then the recorded acceptance run.
const steps: { title: string; text: string; cmd: string[] }[] = [
  {
    title: 'Try it on the PICO emulator',
    text: 'The PICO OS 6 emulator runs on Apple Silicon Macs. Build with the pico-swan XR mode and run the emulator acceptance.',
    cmd: [
      'PICO_XR_MODE=pico-swan yarn pico:build --prebuild',
      'yarn pico:acceptance:emulator --avd NAME --skip-build',
    ],
  },
  {
    title: 'Run it on a headset',
    text: 'A PICO 4 Ultra runs PICO OS 5, so it needs the pico-os5 build. Every device command takes the serial from pico:devices.',
    cmd: [
      'yarn pico:devices --select',
      'PICO_XR_MODE=pico-os5 yarn pico:build --prebuild',
      'yarn pico:run --device SERIAL --skip-build --xr-mode pico-os5',
    ],
  },
  {
    title: 'Record the evidence',
    text: 'The device acceptance installs, launches, scans the log and takes a screenshot. An emulator pass never counts as headset evidence.',
    cmd: ['yarn pico:acceptance:device --device SERIAL --skip-build --json'],
  },
];

const paths: { title: string; text: string; href: string }[] = [
  {
    title: 'Build for PICO from app.config.ts',
    text: 'The @expo-pico/core config plugin writes the manifest, the pico flavor and the launcher contract at prebuild.',
    href: '/docs/packages/core',
  },
  {
    title: 'Render with Viro on OpenXR',
    text: 'Scenes, passthrough, hand tracking and PICO’s own controller models go through the Viro OpenXR view.',
    href: '/docs/guides/viro-on-pico',
  },
  {
    title: 'Put Gaussian avatars in a room',
    text: 'GaussianExpo avatars with speech-driven mouths and tracked or gestured hands, rendered by the splat pass.',
    href: '/docs/persona-call/gaussian-avatars',
  },
  {
    title: 'Play YouTube in the spatial screen',
    text: 'Paste a playlist link; the Mux media gateway streams it into the spatial screen without a WebView.',
    href: '/docs/persona-call/youtube',
  },
  {
    title: 'Call PICO platform services',
    text: 'Account, purchases, subscriptions, achievements, leaderboards, social, rooms and push, each a Nitro Module.',
    href: '/docs/reference/pps-api-surface',
  },
  {
    title: 'Script the PICO CLI',
    text: 'yarn pico:* wraps the pinned PICO CLI with JSON output and fixed exit codes for CI.',
    href: '/docs/automation/pico-cli',
  },
];

function RoomDiagram({ path }: { path: string[] }) {
  const gap = 360 / Math.max(1, path.length - 1);
  return (
    <svg className="flow" viewBox="0 0 440 120" aria-hidden="true">
      <path d={`M40 60H${40 + gap * (path.length - 1)}`} className="wire" />
      {path.map((name, i) => (
        <g key={name} transform={`translate(${40 + gap * i} 60)`}>
          <path d="M-20 -6 0 -16 20 -6 0 4Z" className={i === 0 ? 'node me' : 'node'} />
          <path d="M-20 -6V2L0 12V4ZM20 -6V2L0 12V4Z" className="node-side" />
          <text y="38">{name}</text>
        </g>
      ))}
    </svg>
  );
}

export default function HomePage() {
  const v = pins();
  // The example pins react-viro to a commit of the fork; print that instead of the git URL.
  const viro = v.reactViro.startsWith('git')
    ? `fork @ ${v.reactViro.split('#')[1]?.slice(0, 7) ?? 'git'}`
    : v.reactViro;
  const { total, green, yellow, red, rows } = acceptance;

  return (
    <div className="home">
      <main id="main">
        <section className="hero" aria-labelledby="home-title">
          <div className="wrap">
            <div className="say">
              <p className="eyeline">
                Expo SDK {v.expoSdk} / React Native {v.reactNative} / Nitro Modules v1
              </p>
              <h1 id="home-title">Build Expo apps for PICO headsets</h1>
              <p className="intro">
                Config plugins write the Android project from app.config.ts, Nitro Modules bridge
                PICO platform services, and Viro renders through OpenXR. The example app puts you
                and a Gaussian avatar in a 360° room and plays YouTube on a spatial screen.
              </p>
              <div className="actions">
                <Link className="start" href="/docs/getting-started/quickstart">
                  Start the quick start
                </Link>
                <Link href={setup}>Set up a persona call</Link>
                <Link href="/docs/getting-started/testing-on-pico">Test on PICO</Link>
              </div>
              <p className="truth">
                Runs on a PICO 4 Ultra headset and in CI. The packages install from GitHub release
                branches, not npm.
              </p>
            </div>
            <div className="art">
              <StackArt />
            </div>
          </div>
        </section>

        <section className="lab" aria-labelledby="call-title">
          <div className="wrap">
            <div className="lab-title">
              <h2 id="call-title">Choose who is in the room</h2>
              <Link href={setup}>Read the persona call guide</Link>
            </div>
            <p className="lab-lede">
              Your own avatar is always there. The other avatar is an AI or a person, and the call
              mode decides what you run.
            </p>
            <div className="modes">
              <div className="choices" role="radiogroup" aria-label="Call mode">
                {modes.map((m, i) => (
                  <label key={m.id} className="choice">
                    <input type="radio" name="mode" value={m.id} defaultChecked={i === 0} />
                    <span>{m.label}</span>
                  </label>
                ))}
              </div>
              {modes.map((m) => (
                <div key={m.id} className={`workspace mode-${m.id}`}>
                  <div className="stage">
                    <p className="live">Media path</p>
                    <RoomDiagram path={m.path} />
                    <h3>{m.title}</h3>
                    <p>{m.text}</p>
                    <Link className="more" href={`${setup}${m.anchor}`}>
                      Set this mode up
                    </Link>
                  </div>
                  <div className="snippet">
                    <div className="snippet-head">
                      <span>{m.file}</span>
                    </div>
                    <pre className="source">
                      <code>
                        {m.env.map(([k, val]) => (
                          <span className="ln" key={k}>
                            <span className="tag">{k}</span>=<span className="str">{val}</span>
                          </span>
                        ))}
                      </code>
                    </pre>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="test" aria-labelledby="test-title">
          <div className="wrap">
            <div className="lab-title">
              <h2 id="test-title">Test before you put the headset on</h2>
              <Link href="/docs/getting-started/testing-on-pico">Read the testing guide</Link>
            </div>
            <ol className="steps">
              {steps.map((s) => (
                <li key={s.title}>
                  <h3>{s.title}</h3>
                  <p>{s.text}</p>
                  <pre className="snippet source">
                    <code>
                      {s.cmd.map((c) => (
                        <span className="ln" key={c}>
                          <span className="p">$ </span>
                          {c.split(' ').map((word, i) => (
                            <Fragment key={`${word}-${i}`}>
                              {i > 0 ? ' ' : null}
                              <span className="w">{word}</span>
                            </Fragment>
                          ))}
                        </span>
                      ))}
                    </code>
                  </pre>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section className="proof" aria-labelledby="status-title">
          <div className="wrap">
            <div className="lab-title">
              <h2 id="status-title">What is verified, and how</h2>
              <Link href={dashboardUrl}>Read the evidence for each item</Link>
            </div>
            <p className="lab-lede">
              The {total} acceptance items, in order. Green means the code exists and its tests
              pass. An item that needs a headset or the emulator stays yellow until a run is
              recorded for it.
            </p>
            <figure
              className="gauge"
              aria-label={`Acceptance: ${green} of ${total} green, ${yellow} yellow, ${red} red`}
            >
              <ol className="cells">
                {rows.map((row) => (
                  <li className={cellClass[row.status]} key={row.n}>
                    <Link
                      href={dashboardUrl}
                      title={`${row.n}. ${row.item}: ${row.status.toLowerCase()}`}
                    >
                      <span aria-hidden="true">{row.n}</span>
                      <span className="sr-only">
                        {row.n}. {row.item}: {row.status.toLowerCase()}
                      </span>
                    </Link>
                  </li>
                ))}
              </ol>
              <ul className="read">
                <li>
                  <i className="sw g" aria-hidden="true" />
                  <b>{green}</b> green <small>implemented and verified</small>
                </li>
                <li>
                  <i className="sw y" aria-hidden="true" />
                  <b>{yellow}</b> yellow <small>awaiting external validation</small>
                </li>
                <li>
                  <i className="sw r" aria-hidden="true" />
                  <b>{red}</b> red <small>incomplete or failing</small>
                </li>
              </ul>
            </figure>

            <div className="lower">
              <ul className="paths">
                {paths.map((c) => (
                  <li key={c.href}>
                    <Link href={c.href}>
                      <b>{c.title}</b>
                      <span>{c.text}</span>
                    </Link>
                  </li>
                ))}
              </ul>
              <table>
                <caption>What each kind of check proves</caption>
                <tbody>
                  <tr>
                    <th scope="row">CI</th>
                    <td>
                      The example app builds for the mobile, quest and pico flavors, and the unit,
                      script, contract and pack tests pass. No device is involved.
                    </td>
                  </tr>
                  <tr>
                    <th scope="row">Headset</th>
                    <td>
                      A PICO 4 Ultra on PICO OS 5 ran the example app: install and launch, both Mux
                      scenes, the persona call with two avatars, YouTube on the spatial screen, and
                      PICO’s own controller models, tested while worn.
                    </td>
                  </tr>
                  <tr>
                    <th scope="row">Emulator</th>
                    <td>
                      The PICO OS 6 emulator runs on Apple Silicon macOS and on Windows, not Linux,
                      so no CI job starts it. Its results never stand in for a headset.
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
            <p className="pins">
              Expo SDK {v.expoSdk} / React Native {v.reactNative} / Nitro Modules {v.nitro} /
              react-viro {viro} / PICO Spatial SDK {v.spatialSdk} / PICO CLI {v.picoCli}
            </p>
          </div>
        </section>
      </main>

      <footer className="foot">
        <div className="wrap">
          <span className="ep-mark">
            <b>
              expo<span>pico</span>
            </b>
          </span>
          <a href={repoUrl}>
            github.com/{gitConfig.user}/{gitConfig.repo}
          </a>
        </div>
      </footer>
    </div>
  );
}
