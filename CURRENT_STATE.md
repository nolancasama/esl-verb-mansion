# Current state

The playable prototype implements the four connected areas, shared capability-based
actions, height-aware fixed-step simulation, persistent session puzzle state,
following dog, conversation NPCs, primitive three.js rigs, Japanese UI, dictionary,
collection and optional synthesised audio. The finished language layer is unchanged.

Simulation inputs are `Mansion.move`, `submit`, `select` and `step`. The detached
`window.__mansion.snapshot()` is the semantic acceptance surface: player and dog
clips, action phase/progress/target, following mode, door state, key, box, NPCs,
per-area discoveries, hidden discoveries and counters, response kind, focus and
render statistics. Player-only placement and fast-forward are available under
`?test=1`; there are no discovery-granting helpers.

Unit, browser functional, visual-evidence and render-budget specifications are
included. Implementation validation: `npm test` passed all 338 tests across three
files; `npm run build` passed, including typechecking browser specifications.
Browser acceptance belongs to the controller and has not been run by
the implementation agent. No screenshots or measured WebGL renderer evidence have
been produced during implementation. Visual judgment and physical Chromebook
performance remain unverified.

Prototype limits: flat primitive art; no reload persistence; no external assets,
runtime network calls, or additional runtime dependencies. There is no deployment
or commit in this implementation task.
