# Verb Mansion

A small 3D adventure for Japanese elementary EFL learners. Walk through a mansion,
type an English verb, and discover what the character can do. Built with TypeScript,
Vite and three.js; all geometry and sound are generated locally.

Live: https://nolancasama.github.io/esl-verb-mansion/

Use WASD or arrow keys to walk. Enter focuses the command box; Enter submits and
returns to walking. Escape or an empty Enter leaves the box. Arrow Up recalls the
last command. Click an object to select it; click the floor to clear selection.
The Japanese dictionary finds individual words. The collection contains only
discovered verbs. Sound can be switched off.

The front door slams shut behind you. A slow monster lives in the house, and its
curse has changed the grown-ups into a scarecrow and a hungry ghost. Type `look` or
`read` to see things through the character's eyes, tap English words for their
meaning, collect clues in the 📓 journal, `hide` (and `come out`) when the monster
comes, and restore the cursed people by doing what their children's notes describe.
Together you open the gate to the stairs (chapter 1). The sitting room is safe. Being
caught only sends you back there; nothing is lost. こわさ (the monster setting) is in
the top bar; `?monster=off|gentle|normal` sets it from the URL.

`npm install` installs the existing dependencies. `npm run dev` starts development.
`npm test` runs headless unit tests. `npm run build` typechecks source and browser
specifications and creates the production build. `npm run preview` serves it.

Browser acceptance uses `npm run e2e`, `npm run e2e:visual` (evidence in `shots/`),
and `npm run e2e:perf`. These scripts use the machine-wide browser test lock.

`window.__mansion.snapshot()` provides a detached JSON snapshot including action
phase/progress, clips, discoveries and renderer statistics. `?test=1` additionally
enables player-only `place(area,x,z)`, fixed-step `step(seconds)` and
`monster('wake' | 'rest' | {area,x,z})` helpers; none of them grants discoveries. Nothing persists after a reload.
