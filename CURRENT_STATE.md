# Current State

## Status
Playable prototype, live at https://nolancasama.github.io/esl-verb-mansion/ (push to `main` deploys through GitHub Actions).

## What Exists
Hallway and eight rooms (study, sitting, dog, storage north; greenhouse, kitchen, aquarium, music south), 37 normal and 9 hidden
discoveries, following dog, movable box and key puzzle, locked closet, carried items, invited guest, radio music,
bare-verb context remarks, gestures for verbs with nothing to act on, collection, dictionary, synthesised sound, English TTS.
Puzzle-first investigation (2026-12-24): first-person look/read, five English documents with per-word gloss and read-aloud,
📓 journal, two dial locks (music chest 518, dog safe 743), big key, front door escape ending. Data in `src/data/puzzles.ts`,
UI in `src/ui/investigation.ts`, props in `src/view/puzzles.ts`, first-person camera in `src/view/scene.ts`.
- `src/language` parser and lookup; `src/data` rooms, objects, remarks; `src/sim` headless simulation (`Mansion`);
  `src/view` three.js; `src/ui`; `src/audio`.
- To add a room: `ROOMS`/objects in `src/data/world.ts` (shell, doors and bounds are generic, north or south side), its deeds in
  `src/sim/deeds.ts`, remarks in `remarks.ts`, furniture shapes and state props in `src/view/rooms.ts`, clips in `src/view/rigs.ts`.
  The original three rooms still use their older hand-written logic in `src/sim/simulation.ts`.

## Verified 2026-12-24 (MacBook, hardware GPU Chromium: ANGLE Metal, Apple A18 Pro)
471 unit tests; `npm run e2e:full` 23 browser tests pass (functional, visual, budget) after a fix to a stale-movement race in
`tests/visual/shots.spec.ts` (it also failed on the untouched baseline). Investigation evidence shots (`shots/fp-*.png`) reviewed by eye.

## Known Issues
- Not tried on a physical Chromebook, and not tried with students.
- Placeholder art. In "play", the dog can run through the player while fetching.
- Facing north, a carried basket or plate is hidden behind the player.
- The new rooms have not been played by a person yet; deed timings and remarks are first guesses.
- Progress is lost on reload (on purpose for now).
- Puzzle chain not yet played by a student; document wording and glossary are first drafts.

## Next Steps
Play-test all eight rooms and the puzzle chain (self, then a class); tune remarks, document English, deed timings and hidden verbs.
Then sessionStorage save, art, and the design-only phase 2 (ghost, dog's ball, mild monster) from `SPEC.md`.
