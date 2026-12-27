# Current State

## Status
Survival-horror phase 1 (ground floor) is built and live at https://nolancasama.github.io/esl-verb-mansion/
(push to `main` deploys through GitHub Actions). Phases 2 (first floor) and 3 (basement, finale) are design only, in `SPEC.md`.

## What Exists
- **Architecture (redesigned 2026-12-27):** an original Victorian mansion built from data in `src/data/architecture.ts`
  (12 rooms, 18 doorways, camera zones, planned upper floor and basement). Foyer -> grand arch -> double-height stair hall
  (staircase, balcony, chandelier); study, sitting room (safe), music salon, gallery, service passage, dog boot room,
  storage, kitchen, glass greenhouse, aquarium room. Loops round the hall; two locked shortcuts (storage-kitchen bolt,
  greenhouse-aquarium door overgrown until the gardener is back). Renderer `src/view/architecture.ts` (walls with real
  openings, canvas textures, mouldings by rank, plaques, staircase), furniture `src/view/furnishings.ts`, perspective
  camera zones and neighbour shells under a dark veil in `src/view/scene.ts`. Routing is a doorway graph
  (`src/sim/navigation.ts`) for the player, dog, guests, allies and monster.
- Story and horror from phase 1 unchanged in behaviour: gardener (scarecrow) and chef (ghost) restorations, the monster from
  the cellar door (now in the service passage), hiding places in every room (13), caught -> sitting room, こわさ setting.
- All old puzzles kept with exact relationships (each room's furniture moved as a block; `src/sim/legacy.ts` maps old
  coordinates for tests): box/shelf/key, chairs (3), red books (4), aquarium 518, clock 7:00, safe 743, sock-king closet
  (now in the gallery), study note, diary, Ken's letter, stair gate (foot of the grand staircase).

## Verified 2026-12-27 (MacBook, hardware GPU Chromium: ANGLE Metal, Apple A18 Pro)
646 unit tests; functional e2e 9/9; visual tier 18/18 (architecture, horror, hiding, investigation evidence in `shots/`,
reviewed by eye); perf 2/2: every room <= 113 draw calls and the busiest rooms with the monster <= 120 (budget 120). Build passes.

## Known Issues
- Draw-call headroom is small (hall + monster = 120). New detail must be batched; `info().breakdown` in the test seam shows
  where draws go.
- The front door is on the camera-side wall, so in the room view it is cut low; its seal shows as purple light on the floor
  and fully through the eyes (`look`/`read`).
- Not played by students or on a physical Chromebook; walking distances (front door to greenhouse about 12 s) untested in class.
- Bundle about 830 kB (one JS chunk). Progress is lost on reload (on purpose); only こわさ is remembered per device.

## Next Steps
1. Play-test chapter 1 in the new house (self, then a class): orientation, camera zones, monster encounters with the loops.
2. Phase 2: first floor over the balcony using `PLANNED` (rooms with `floor: 1`, stairs transition, monster on the stairs).
3. Phase 3: basement and the cooperative finale. Consider sessionStorage save before chapters get longer.

## Codex / Delegated Work
None in flight. The architectural redesign was done directly by Claude at the user's request (no delegation).
