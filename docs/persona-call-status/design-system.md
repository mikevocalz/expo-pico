# Design system: call-status tokens and variants

Skill: `design:design-system` (extend). Lens: Alan Dye (visionOS HIG) for "content first, chrome recedes". Lens only.

## Problem

The plate's title showed the call phase ("In call", "Reconnecting…") and nothing about the motion feed. When her movement lagged or froze, the plate still said "In call".

## Existing patterns reused

| Existing part                                              | Reused as          | Why no new component                                                                                                                                                                              |
| ---------------------------------------------------------- | ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ViroUITitle` (60, bold, `text`)                           | Status label       | Same place and size as the old phase title, so the plate's hierarchy is unchanged.                                                                                                                |
| `ViroUIText` (48, `secondaryText`)                         | Status detail line | Already the plate's status line.                                                                                                                                                                  |
| `ViroUIIcon` with its `tone` inks                          | Status glyph       | Polygon icons from the kit; no image files.                                                                                                                                                       |
| `ViroUIRow`                                                | Icon + label line  | Same 0.84 row width as the button rows.                                                                                                                                                           |
| Theme: `showcase/theme.ts` `PALETTE` via `ViroUI.setTheme` | Card, text         | Imported by the plate so the numbers below hold even if the showcase scene never loaded. `success`, `warning`, `danger` come from the kit's DARK preset because `PALETTE` does not override them. |

## Tokens (all in `example/src/persona-call/callStatus.ts`)

| Token                               | Value            | Theme source                           |
| ----------------------------------- | ---------------- | -------------------------------------- |
| `CALL_STATUS[s].tone` = `secondary` | `#A3BBCF`        | `PALETTE.secondaryText` (ink `inkDim`) |
| `CALL_STATUS[s].tone` = `success`   | `#33873A`        | kit `successLit`                       |
| `CALL_STATUS[s].tone` = `warning`   | `#AE6400`        | kit `warningLit`                       |
| `CALL_STATUS[s].tone` = `danger`    | `#D6332B`        | kit `dangerLit`                        |
| Label colour                        | `#ECF7FF`        | `PALETTE.text` (always; never tinted)  |
| Detail colour                       | `#A3BBCF`        | `PALETTE.secondaryText`                |
| Card                                | `#0B1424`        | `PALETTE.card`                         |
| `CALL_STATUS_ICON_SIZE`             | 0.075 card units | ~0.6 of the title's line height        |
| `CALL_STATUS_TIMING.weakAfterMs`    | 700 ms           |                                        |
| `CALL_STATUS_TIMING.minShownMs`     | 1500 ms          |                                        |
| `CALL_STATUS_TIMING.reconnectedMs`  | 2500 ms          |                                        |

## Variants

| Variant       | Icon      | Tone      | Label           | Detail                                     | Severity |
| ------------- | --------- | --------- | --------------- | ------------------------------------------ | -------- |
| `connecting`  | `refresh` | secondary | Connecting      | Joining in a moment                        | 1        |
| `live`        | `dot`     | success   | Live            | (persona activity: Listening / Speaking …) | 0        |
| `weak`        | `info`    | warning   | Weak connection | Movement may lag                           | 2        |
| `lost`        | `pause`   | danger    | Motion paused   | Holding the last pose                      | 3        |
| `reconnected` | `check`   | success   | Back to live    | Connection restored                        | 0        |

Rules:

- Each variant has its own icon shape and its own label. Colour repeats what shape and text already say. A unit test enforces unique icons and labels.
- Only the icon is coloured. Label text stays `text` white so its contrast never depends on the tone.
- `severity` orders the states for the debounce (a lower-severity state cannot replace weak/lost before `minShownMs`).
- No new palette colours were added.

## API

```ts
<CallPlate distance={1.5} status={status} />   // status?: CallStatus
```

Without `status`, the plate derives it from the call phase (`joining` → connecting, `connected` → live, `reconnecting` → weak). Idle, ended and failed phases keep the old phase title.

## Do / don't

| Do                                       | Don't                                                                  |
| ---------------------------------------- | ---------------------------------------------------------------------- |
| Swap the title in place                  | Add a banner or second card; the plate would grow and move its buttons |
| Keep the detail line at 2 reserved lines | Let the detail wrap freely; buttons would jump between states          |
| Use the kit tones                        | Add new hexes for status                                               |
