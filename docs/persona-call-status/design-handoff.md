# Handoff: call-status states, timings and triggers

Skill: `design:design-handoff`.

## Overview

The persona call plate shows one of five call statuses while a call is joining or up. Integration feeds the status from the transport connection state and the motion buffer state; the plate renders it. Files:

- `example/src/persona-call/callStatus.ts`: mapping, debounce stepper, tokens, copy.
- `example/src/persona-call/callPlate.tsx`: rendering (`status?: CallStatus` prop).
- `example/src/persona-call/__tests__/callStatus.test.ts`: tests.

## Integration API

```ts
type CallTransport = 'connecting' | 'connected' | 'reconnecting';
type MotionBufferState = 'buffering' | 'live' | 'holding' | 'lost' | 'recovering';
type CallStatus = 'connecting' | 'live' | 'weak' | 'lost' | 'reconnected';

mapCallStatus(input: { transport: CallTransport; motion: MotionBufferState }): CallStatus;      // instantaneous
transportFromPhase(phase: CallPhase): CallTransport | null;                                     // null = no call
initialCallStatusTrack(now: number): CallStatusTrack;
stepCallStatus(prev: CallStatusTrack, input: CallStatusInput, now: number): CallStatusTrack;    // debounced
callStatusWakeAt(track: CallStatusTrack): number | null;                                        // next re-evaluation time
```

Wiring recipe (for integration, in a Zustand store, not `useState`):

1. On call start: `track = initialCallStatusTrack(Date.now())`.
2. On every motion buffer or transport change: `track = stepCallStatus(track, input, Date.now())`.
3. After each step: `const at = callStatusWakeAt(track)`; if not null, set one timer for `at - now` that steps again with the same input. Clear the previous timer first.
4. Render `<CallPlate distance={1.5} status={track.status} />`.

## Instantaneous mapping (priority top to bottom)

| Condition                                    | Status                                                   |
| -------------------------------------------- | -------------------------------------------------------- |
| transport `connecting`                       | connecting                                               |
| motion `lost`                                | lost                                                     |
| transport `reconnecting` or motion `holding` | weak                                                     |
| motion `buffering`                           | connecting (treated as weak once the call has been live) |
| motion `recovering`                          | reconnected                                              |
| motion `live`                                | live                                                     |

## Debounced transitions (`stepCallStatus`)

| From                     | Trigger                                                  | To          | Timing                                                      |
| ------------------------ | -------------------------------------------------------- | ----------- | ----------------------------------------------------------- |
| connecting               | first `live` frames                                      | live        | immediate (no "Back to live" on first connect)              |
| live                     | raw weak (holding / reconnecting / buffering after live) | weak        | only after **700 ms** continuous (`weakAfterMs`)            |
| live                     | raw weak that ends before 700 ms                         | live        | stays live; nothing shown                                   |
| live / weak / connecting | motion `lost`                                            | lost        | immediate (the buffer already waited before declaring lost) |
| weak                     | motion `lost`                                            | lost        | immediate (escalation never waits)                          |
| lost                     | raw weak                                                 | weak        | after lost has shown **1500 ms** (`minShownMs`)             |
| weak / lost              | `recovering` or `live`                                   | reconnected | after the degraded state has shown **1500 ms**              |
| reconnected              | motion still `recovering`                                | reconnected | holds while recovering                                      |
| reconnected              | motion `live`                                            | live        | **2500 ms** after reconnected appeared (`reconnectedMs`)    |
| any                      | phase idle / ended / failed                              | (none)      | plate shows phase title                                     |

All three timings live in `CALL_STATUS_TIMING`.

## Visual spec

| Part      | Component                                         | Token                                                                        |
| --------- | ------------------------------------------------- | ---------------------------------------------------------------------------- |
| Title row | `ViroUIRow width={0.84} justify="start"`          |                                                                              |
| Glyph     | `ViroUIIcon size={CALL_STATUS_ICON_SIZE}` (0.075) | `CALL_STATUS[s].icon`, `.tone`                                               |
| Label     | `ViroUITitle`                                     | `CALL_STATUS[s].label`, colour `text`                                        |
| Detail    | `ViroUIText lines={2}`                            | `CALL_STATUS[s].detail`, live shows persona activity; colour `secondaryText` |

Variants, colours and contrast: see `design-system.md` and `accessibility-review.md`.

## Animation / motion

| Element           | Trigger       | Animation          | Duration |
| ----------------- | ------------- | ------------------ | -------- |
| Title row, detail | status change | none: instant swap | 0 ms     |

On purpose: a world-locked plate at the edge of view should not move. The debounces keep swaps to at most about one per 1.5 s during trouble.

## Edge cases

- **Status prop present but phase is idle/ended/failed**: prop is ignored; phase title shows.
- **No `status` prop** (the AI-only call, which has no motion link): derived from phase: joining → connecting, connected → live, reconnecting → weak. A reconnect that carries an error shows no status strip: the phase title ("Reconnecting…") and the error text, as before the strip existed (`plateStatus`).
- **Error while failed**: the error string shows in the detail line, as before.
- **Long translations**: label must fit one line (~22 characters at 60 pt); detail has 2 reserved lines.
- **Clock jumps**: pass a monotonic clock (`performance.now()` or the media clock) to `stepCallStatus`; the stepper only compares differences.

## Accessibility notes

- Icon + label carry meaning; colour is redundant.
- Follow-up for integration: speak the label on transitions into weak, lost and reconnected, since Viro has no accessibility tree.
