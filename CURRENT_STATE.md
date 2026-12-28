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

## Visual overhaul (2026-12-28, user plan "Professional Visual Quality and Chromebook Optimization")
Accepted with changes (see DESIGN_DECISIONS 2026-12-28). Rendering foundation: static architecture and furniture merged per
room into a few atlas/vertex-colour batches with baked AO (`src/view/kit.ts`, `textures.ts`), architectural kit
(`archkit.ts`), furniture kit (`furniture-kit.ts`), per-room lighting data (`src/data/lighting.ts`, `src/view/lighting.ts`:
hemisphere/key blend, sconces, additive floor pools and wall washes with flicker), storytelling details (`story.ts`). Stair
hall benchmark (staircase, chandelier, portraits, marble inlay). Characters reshaped with painted faces, blink, breathing,
gaze and fear (`rigs.ts`, `monster.ts`, `portraits.ts`), restoration effect. Hiding overlays redrawn (`src/ui/style.css`).
Quality presets がしつ: かるい (default) / ふつう / きれい (`src/view/quality.ts`, `src/ui/quality.ts`), adaptive render scale.

## Verified 2026-12-28 (MacBook, hardware GPU Chromium: ANGLE Metal, Apple A18 Pro)
646 unit tests; functional e2e 9/9; visual tier 18/18 (reviewed by eye); perf 3/3: every room <= 78 draw calls (was up to
113) and <= 45k triangles, busiest with the monster 82 (hall); presets draw identical scenes; 60 fps, p95 16.7 ms in the hall
on all presets (desktop figure). Chromebook performance not measured (no physical device). Build passes.

## Known Issues
- Draw-call headroom is comfortable now (hall + monster = 82 of 120). Keep merging new static detail through RoomBuilder.
- Furniture not yet rebuilt with the kit: rack, oven, statue, alcove, dog bed, globe, radio cabinet, drum, greenhouse
  planters and pots, sink/board details; first-person close-ups of documents, keys and locks unchanged.
- The 2D hiding overlays and the new lighting were judged from screenshots only, not in play.
- The front door is on the camera-side wall, so in the room view it is cut low; its seal shows as purple light on the floor
  and fully through the eyes (`look`/`read`).
- Not played by students or on a physical Chromebook; walking distances (front door to greenhouse about 12 s) untested in class.
- Bundle about 830 kB (one JS chunk). Progress is lost on reload (on purpose); only こわさ and がしつ are remembered per device.

## Next Steps
1. Play-test chapter 1 in the new house on a real Chromebook (Lenovo 500e): FPS with がしつ かるい, whether the adaptive
   scale engages, readability of objects in the darker rooms, monster encounters with the loops.
2. Finish the furniture rollout for the remaining kinds above and the first-person close-ups (documents, keys, locks).
3. Phase 2: first floor over the balcony using `PLANNED` (rooms with `floor: 1`, stairs transition, monster on the stairs).
4. Phase 3: basement and the cooperative finale. Consider sessionStorage save before chapters get longer.

## Codex / Delegated Work
None in flight. 2026-12-28: slices A (foundation + hall), B (characters/effects) and E (overlays) by Codex, reviewed and
accepted; A's atmosphere correction, C (furniture) and D (presets) finished by Claude after Codex hit its usage limit.
