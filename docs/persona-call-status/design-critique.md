# Design critique: call status in the persona call plate

Skill: `design:design-critique`. Lenses (used as viewpoints only; none of these people or agencies took part): Alan Dye (visionOS HIG), Joshua To (Meta Reality Labs design), Rauno Freiberg (interaction), Emil Kowalski (motion), MetaLab, ustwo, Instrument.

## Overall impression

The status now leads the plate with one glyph and one or two words, which is the right weight for something read in a glance while looking at a person. The biggest risk was flicker and alarm from a buffer that changes state often; the debounces handle that.

## Ranked issues

| #   | Issue                                                                                                                                             | Lens                         | Severity | Outcome                                                                                                                                                                                                                               |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | The plate said "In call" while their motion froze; the person had no way to tell lag from a hung app.                                             | Joshua To                    | Critical | **Fixed.** Five explicit states fed by `{transport, motion}`; lost shows **Motion paused / Holding the last pose**.                                                                                                                   |
| 2   | A status driven straight from the buffer would flicker on every 200–400 ms stall, drawing the eye from her face.                                  | Rauno Freiberg               | Critical | **Fixed.** `stepCallStatus`: weak only after 700 ms of continuous holding; weak/lost stay at least 1500 ms; blips that never showed weak go straight back to Live with no "Back to live".                                             |
| 3   | Severity by colour alone (green/amber/red).                                                                                                       | ustwo (inclusive design)     | Major    | **Fixed.** Unique icon and label per state; label text never tinted.                                                                                                                                                                  |
| 4   | Plate height changed with text length, so buttons jumped when the status changed, and a pointer resting on End call could land on another button. | Rauno Freiberg               | Major    | **Fixed.** Detail line reserves 2 lines; status swaps the title in place instead of adding a banner.                                                                                                                                  |
| 5   | "Motion lost" / "Frozen" wording made people likely to end a call that would recover.                                                             | MetaLab (voice)              | Major    | **Fixed.** **Motion paused** + "Holding the last pose".                                                                                                                                                                               |
| 6   | A pulsing or spinning icon for Connecting would be in peripheral view for the whole join.                                                         | Emil Kowalski                | Moderate | **Explained, not added.** No animation; the `refresh` glyph is static. Peripheral motion in a headset pulls gaze. Revisit only if testing (Task 1) shows people miss the join finishing.                                              |
| 7   | The 2.5 s "Back to live" can be missed if the person is looking away when it happens.                                                             | Alan Dye (glanceability)     | Moderate | **Explained.** Kept short so the plate settles fast; Task 5 in the test script checks it. If most participants miss it, raise `reconnectedMs` (one constant).                                                                         |
| 8   | Transport `reconnecting` maps to **Weak connection** even when audio has fully dropped; "Movement may lag" undersells it.                         | Instrument (systems honesty) | Moderate | **Explained.** Five states were the brief. When the drop lasts, the motion buffer reaches `lost` and the plate escalates to **Motion paused**. If integration can tell audio is down, add a sixth state rather than overloading weak. |
| 9   | The old error string ("Connection dropped: <reason>") no longer shows during reconnecting.                                                        | Joshua To                    | Minor    | **Explained.** Raw transport reasons are developer text; they stay visible in the debug overlay and still show for failed calls.                                                                                                      |
| 10  | No spoken status, since Viro exposes no accessibility tree.                                                                                       | ustwo                        | Minor    | **Open.** Handoff lists spoken announcement on degradations as an integration follow-up.                                                                                                                                              |

## Visual hierarchy

- Eye goes first to the glyph + label at the top of the plate (correct), then to the detail, then the buttons.
- Live is the quietest state: a small green dot and one word. Degraded states are louder only through icon colour and wording, not size.

## What works

- Zero new components or colours; everything comes from the ViroUI kit and the existing theme.
- Status logic is pure and unit-tested, so integration can wire it without touching the plate.
