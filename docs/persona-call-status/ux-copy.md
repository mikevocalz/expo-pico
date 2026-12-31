# UX copy: call status

Skill: `design:ux-copy`. Context: a short status strip on a floating plate under the persona, read at a glance in a headset while talking. The person is mid-conversation; the copy must not alarm or ask them to act when the system is recovering by itself.

## Recommended copy (label / detail)

| State           | Label (the one line) | Detail                                            |
| --------------- | -------------------- | ------------------------------------------------- |
| Connecting      | **Connecting**       | Joining in a moment                               |
| Live            | **Live**             | (persona activity: Listening, Speaking, Thinking) |
| Weak connection | **Weak connection**  | Movement may lag                                  |
| Motion lost     | **Motion paused**    | Holding the last pose                             |
| Reconnected     | **Back to live**     | Connection restored                               |

## Alternatives considered

| State       | Option            | Why not                                                                                                 |
| ----------- | ----------------- | ------------------------------------------------------------------------------------------------------- |
| Connecting  | "Connecting…"     | Ellipsis implies animation we do not draw; the `refresh` icon carries the "in progress" sense.          |
| Weak        | "Poor connection" | "Poor" reads as a judgement of the person's network; "Weak" is neutral and common.                      |
| Weak        | "Lagging"         | Jargon for some, and says nothing about cause.                                                          |
| Motion lost | "Motion lost"     | "Lost" sounds permanent and makes people end the call. "Paused" says it will come back.                 |
| Motion lost | "Frozen"          | Accurate but alarming, and suggests the app hung.                                                       |
| Reconnected | "Reconnected"     | Fine, but "Back to live" names the state you are now in and pairs with the **Live** label that follows. |

## Rationale

- Labels are 2 words or fewer, 15 characters max (`Weak connection`), so they fit the title line without wrapping at 1.5 m.
- Details say what the person will see, not what the system did ("Movement may lag", not "Motion buffer holding").
- No calls to action: every degraded state recovers without the person's help, and End call is right below if they want it.
- "She/her" matches the persona copy used elsewhere in the experience.

## Localization notes

- Keep the label to one line: allow 40% expansion (German "Schwache Verbindung" is 19 characters; the title line holds about 22 at 60 pt).
- "Back to live" is idiomatic; translate as "connected again" rather than literally.
- The detail line reserves 2 lines, so longer translations fit without moving the buttons.
