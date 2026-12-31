# Usability test script: noticing lag, freezing and recovery in a persona call

Skill: `design:user-research` (usability testing). Lenses used while writing: Joshua To (Meta Reality Labs design) for in-headset comfort, Rauno Freiberg for interaction timing. Lenses only; neither person took part or reviewed this.

## Goal

Find out whether people in the headset notice when the persona's motion lags, freezes and recovers, whether they understand the status line on the call plate, and whether the debounce timings feel calm or slow.

## Setup

- 5 to 8 participants who have used a VR headset at least once. Include at least one person who wears glasses and one with reduced colour vision (deuteranopia or protanopia if you can recruit for it).
- PICO headset running the example app, Persona Call scene, plate at the default 1.5 m.
- The facilitator controls network conditions from a laptop: a throttle that adds delay, a drop that stops motion frames but keeps audio, and a full transport drop. Script each fault so it starts on a cue, not by chance.
- Record the headset view and audio. Note the time each fault starts and the time the participant first says or shows they noticed it.
- Session length: 35 minutes.

## Introduction (3 min)

"We're testing the call, not you. Please think aloud: say what you see and what you think is happening. If something looks wrong, say so. You can take the headset off at any time."

## Task 1: Start the call and say when she is really there (5 min)

Prompt: "Start a call with the persona. Tell me the moment you think the call is properly live."

Fault: none. Motion buffer fills normally.

Watch for:

- Do they read the plate, or judge by her movement?
- Do they say "live" when the plate shows **Live**, or earlier while it still shows **Connecting**?

Measure: time between plate turning **Live** and participant saying it is live.

## Task 2: A short hiccup (5 min)

Prompt: "Ask her about her day and keep talking for a minute."

Fault: two motion stalls of 400 ms each (shorter than the 700 ms weak debounce), 20 s apart.

Watch for:

- Did they notice the stalls at all?
- The plate should stay **Live**. Did anyone wish it had told them?

Measure: noticed yes/no, and whether they wanted a warning.

## Task 3: Lag that lasts (6 min)

Prompt: "Keep the conversation going. Tell me if anything changes."

Fault: motion holds for 4 s, then recovers.

Watch for:

- Time to notice, and whether they noticed from her body or from the plate (**Weak connection**, info icon).
- Ask after: "What did the plate tell you? What did you think you should do?"
- After recovery: did they see **Back to live**, and did it reassure them?

Measure: time to notice; correct explanation of the status in their own words.

## Task 4: She freezes (6 min)

Prompt: "Carry on talking with her."

Fault: motion frames stop for 8 s while audio continues, then recover.

Watch for:

- Do they think the whole call dropped? The plate should say **Motion paused / Holding the last pose**.
- Do they keep talking (correct, audio is still up) or stop?
- Do they reach for **End call** or **Recenter**? That signals the copy did not reassure them.

Measure: kept talking yes/no; any wrong action taken.

## Task 5: Full drop and recovery, plate out of view (6 min)

Prompt: "Look over at the window on your left for a moment, then come back to her." (Puts the plate in the periphery.)

Fault: transport drop for 6 s starting while they look away, then reconnect.

Watch for:

- When they look back, can they tell from the plate what happened while they were away? (It may already show **Back to live**, or **Live** if they took longer than 2.5 s.)
- Ask: "Did anything happen while you were looking away?"

Measure: correct account of the drop yes/no. If most say no, the reconnected hold (2.5 s) is too short for the periphery case.

## Debrief (4 min)

1. "Which moment felt worst?"
2. "Was the plate ever wrong about what was happening?"
3. "Did anything on the plate distract you from her?"
4. Show the five labels on a card in the headset and ask them to explain each in their own words.

## What to synthesise

- Per task: noticed / time to notice / understood / wrong action.
- Whether 700 ms, 1500 ms and 2500 ms feel right; adjust `CALL_STATUS_TIMING` in `example/src/persona-call/callStatus.ts`.
- Any participant with reduced colour vision who could not tell weak from lost: check that icon shape carried it.
