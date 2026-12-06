# Current State

## Status
Playable prototype, live at https://nolancasama.github.io/esl-verb-mansion/ (push to `main` deploys through GitHub Actions).

## What Exists
Hallway and eight rooms (study, sitting, dog, storage north; greenhouse, kitchen, aquarium, music south), 37 normal and 9 hidden
discoveries, following dog, movable box and key puzzle, locked closet, carried items, invited guest, radio music,
bare-verb context remarks, gestures for verbs with nothing to act on, collection, dictionary, synthesised sound, English TTS.
- `src/language` parser and lookup; `src/data` rooms, objects, remarks; `src/sim` headless simulation (`Mansion`);
  `src/view` three.js; `src/ui`; `src/audio`.
- To add a room: `ROOMS`/objects in `src/data/world.ts` (shell, doors and bounds are generic, north or south side), its deeds in
  `src/sim/deeds.ts`, remarks in `remarks.ts`, furniture shapes and state props in `src/view/rooms.ts`, clips in `src/view/rigs.ts`.
  The original three rooms still use their older hand-written logic in `src/sim/simulation.ts`.

## Verified 2026-12-07
444 unit tests; functional (5), visual (11) and budget (1) browser tests pass on GTX 1080 Chromium. Budget covers all nine areas.
Evidence shots for every new-room interaction reviewed by eye (`tests/visual/rooms.spec.ts`, written to `shots/`).

## Known Issues
- Not tried on a physical Chromebook, and not tried with students.
- Placeholder art. In "play", the dog can run through the player while fetching.
- Facing north, a carried basket or plate is hidden behind the player.
- The new rooms have not been played by a person yet; deed timings and remarks are first guesses.
- Progress is lost on reload (on purpose for now).

## Next Steps
Play-test all eight rooms (self, then a class); tune remarks, deed timings and which verbs are hidden. Then art and save progress.
