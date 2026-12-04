# Current State

## Status
Playable prototype, live at https://nolancasama.github.io/esl-verb-mansion/ (push to `main` deploys through GitHub Actions).

## What Exists
Hallway and three rooms, 14 normal and 4 hidden discoveries, following dog, movable box and key puzzle, locked closet,
bare-verb context remarks, gestures for verbs with nothing to act on, collection, dictionary, synthesised sound, English TTS.
- `src/language` parser and lookup; `src/data` rooms, objects, remarks; `src/sim` headless simulation (`Mansion`);
  `src/view` three.js; `src/ui`; `src/audio`.
- To add a room: data in `src/data/world.ts` and `remarks.ts`. The room shell, door positions and `insideFloor` bounds still assume
  three 7x7 rooms north of the hallway, and new furniture kinds need a shape in `src/view/scene.ts`.

## Verified 2026-12-04
348 unit tests; 11 browser tests (functional, visual, budget) on GTX 1080 Chromium. Max 79 draw calls and about 2,400 triangles in the
evidence shots. Screenshots reviewed by eye.

## Known Issues
- Not tried on a physical Chromebook, and not tried with students.
- Placeholder art. In "play", the dog can run through the player while fetching.
- Progress is lost on reload (on purpose for now).

## Next Steps
Classroom or self play-test of the discovery loop; adjust remarks and discoveries. Only then add rooms or improve visuals.
