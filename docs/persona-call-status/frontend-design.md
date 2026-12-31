# frontend-design

The `frontend-design` skill is **not installed** in this environment, so it could not be run.

Instead, the status treatment was designed and built directly inside the existing plate, with no new screen or panel:

- File: `example/src/persona-call/callPlate.tsx`.
- The plate title becomes a row: `ViroUIIcon` (state glyph, kit tone) + `ViroUITitle` (state label). When there is no call (idle, ended, failed) the title is the old phase text.
- The existing status line (`ViroUIText`) shows the state's detail; in **Live** it goes back to the persona activity line (Listening, Speaking, control-channel gap). It reserves 2 lines so the buttons below never shift when the state changes.
- All presentation comes from `CALL_STATUS` in `example/src/persona-call/callStatus.ts`; the plate holds no copy or colour of its own for status.
- `CallPlate` takes an optional `status` prop for integration. Without it the plate derives status from the call phase.
- No animation was added: in a headset, a pulsing element at the edge of view pulls the eye off the persona (Emil Kowalski lens: motion only where it explains something). State changes are an instant swap; the debounces in `stepCallStatus` keep swaps rare.
