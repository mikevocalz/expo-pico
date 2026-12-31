# Accessibility review: call status on the plate

Skill: `design:accessibility-review`. Standard: WCAG 2.1 AA where it applies to a world-locked 3D panel, plus angular-size checks for headset legibility. Date: 2026-12-31. Numbers are computed from the code and theme; nothing here was measured on a headset.

## Summary

Issues found: 3 | Critical: 0 | Major: 1 (fixed) | Minor: 2 (1 fixed, 1 open, explained)

## Geometry used

- `ViroUICard readFrom={1.5}` scales the card by 1.5 / 2.2 = **0.682** (kit `READ_AT` = 2.2 m).
- Kit text: `TEXT_SCALE` 0.115, fontSize 100 = 1 m em at scale 1. Line height = 1.3 em.
- Angle = 2 · atan(h / 2 / 1.5 m).

## Text size at 1.5 m

| Element                             | fontSize    | Em height on plate | Angular em             | Approx. cap height | At ~20 px/deg* |
| ----------------------------------- | ----------- | ------------------ | ---------------------- | ------------------ | -------------- |
| Status label (`ViroUITitle`)        | 60 bold     | 47.0 mm            | **1.80° (108 arcmin)** | ~76 arcmin         | ~36 px em      |
| Status detail (`ViroUIText`)        | 48          | 37.6 mm            | **1.44° (86 arcmin)**  | ~61 arcmin         | ~29 px em      |
| Status icon                         | 0.075 units | 51.1 mm            | **1.95° (117 arcmin)** | n/a                | ~39 px         |
| Asset label under plate (unchanged) | 0.045 m em  | 45 mm              | 1.72°                  |                    |                |

*Pixel density is an assumption for a current PICO headset, not a measured value.

Both text sizes are well above the ~1° (60 arcmin) em that headset guidelines commonly treat as the floor for body text, and the label is about 1.25x the detail, so hierarchy holds.

## Colour contrast (card `#0B1424`)

| Element                                           | Foreground                        | Ratio                | Required     | Pass |
| ------------------------------------------------- | --------------------------------- | -------------------- | ------------ | ---- |
| Status label                                      | `#ECF7FF` (text)                  | **16.95:1**          | 4.5:1        | Yes  |
| Detail line                                       | `#A3BBCF` (secondaryText)         | **9.27:1**           | 4.5:1        | Yes  |
| Icon, connecting                                  | `#A3BBCF`                         | 9.27:1               | 3:1 (1.4.11) | Yes  |
| Icon, live / reconnected                          | `#33873A` successLit              | **4.10:1**           | 3:1          | Yes  |
| Icon, weak                                        | `#AE6400` warningLit              | **4.06:1**           | 3:1          | Yes  |
| Icon, lost                                        | `#D6332B` dangerLit               | **3.83:1**           | 3:1          | Yes  |
| Icons under kit `highContrast` theme (black card) | `#227B29` / `#9E5800` / `#CB211D` | 3.93 / 3.85 / 3.77:1 | 3:1          | Yes  |

## Findings

### Perceivable

| #   | Issue                                                                                                                                             | Criterion             | Severity | Outcome                                                                                                                                                                                                 |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Meaning by colour alone: green / amber / red would be the only difference between live, weak and lost for people with red-green colour blindness. | 1.4.1 Use of Color    | Major    | **Fixed.** Each state has a unique icon shape (`refresh`, `dot`, `info`, `pause`, `check`) and a unique label; colour is the third signal. Unit test enforces unique icons and labels.                  |
| 2   | Tinted label text would fall below 4.5:1 (e.g. danger red as text is 3.83:1).                                                                     | 1.4.3 Contrast        | Minor    | **Fixed.** Label text is always `text` white; only the icon takes the tone.                                                                                                                             |
| 3   | Viro's scene graph publishes no accessibility nodes, so a screen reader cannot announce status changes.                                           | 4.1.3 Status Messages | Minor    | **Open, explained.** Not fixable inside the plate. Integration could speak the label through the existing audio path on transitions into weak/lost/reconnected; recorded in the handoff as a follow-up. |

### Operable

No new interactive elements. Status is read-only; existing buttons and their sizes are unchanged.

### Understandable

- Status changes are debounced (700 ms before weak, 1500 ms minimum on screen for weak/lost) so nothing flashes; no state changes more than about once a second. Meets 2.3.1 (no flashing) with margin.
- Reconnected confirmation lasts 2.5 s and needs no action, so there is no time limit on the person (2.2.1 not triggered).

### Layout stability

The detail line reserves 2 lines in every state, so the plate's buttons do not move when the status changes and a pointer aimed at End call stays on it.

## Priority fixes

1. Done: icon + text redundancy for every state.
2. Done: label always white.
3. Follow-up for integration: spoken status on degradations (no Viro a11y tree).
