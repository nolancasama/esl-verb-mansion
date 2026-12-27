# Current State

## Status
Survival-horror phase 1 (ground floor) is built and live at https://nolancasama.github.io/esl-verb-mansion/
(push to `main` deploys through GitHub Actions). Phases 2 (first floor) and 3 (basement, finale) are design only, in `SPEC.md`.

## What Exists
- Hallway (now to x 23.5) and eight rooms, 37 normal and 9 hidden discoveries, the dog, the box/key puzzle, deeds, investigation
  (first-person look/read, documents with per-word gloss, 📓 journal, dial locks).
- Story: the front door slams and stays sealed; the sitting room is the safe room where Hana and Ken (the existing NPCs) hide.
  Gardener = scarecrow in the greenhouse (dog + yellow flower), chef = ghost in the kitchen (tomato-and-carrot soup; tomatoes
  only after the gardener heals them). Gardener cuts the stair-gate vines, chef gives the stairs key -> chapter 1 end card.
  Old chain (study note -> key -> closet -> aquarium 518 -> chest -> safe 743) now ends in Ken's soup letter.
- Monster (`src/sim/monster.ts`, data `src/data/monster.ts`): wakes at the storage key or 240 s, comes up through the cellar
  door, patrols, hears, sees, chases, searches, sniffs hiding places; never enters the sitting room. Caught = wake in the
  sitting room with nothing lost. こわさ setting (off/gentle/normal, default gentle; `?monster=`), typing/reading slows it
  within a budget. `hide`/`come out`, `run`, `listen` (direction arrow), threat eye, vignette, "!"/"?" markers, sounds.
- Hiding places in every area (`src/data/hiding.ts`), first-person on the live scene with a CSS frame per style.
- Visual layer `src/view/horror.ts` (monster/ghost/scarecrow/restored rigs, transformation, cellar door, stair gate, seal,
  first-person walls); HUD `src/ui/horror.ts`; inhabitants logic `src/sim/inhabitants.ts`; contract `src/sim/contract.ts`.

## Verified 2026-12-27 (MacBook, hardware GPU Chromium: ANGLE Metal, Apple A18 Pro)
554 unit tests; functional e2e 9/9; visual tier 17/17 (horror evidence `shots/horror-*.png` reviewed by eye); perf 2/2 including
the greenhouse, kitchen and hallway with the monster present (<= 120 draw calls, <= 60k triangles). Build passes.

## Known Issues
- Not played by students or on a physical Chromebook yet; monster tuning, wake time and document English are first guesses.
- Bundle 821 kB (224 kB gzip): one JS chunk.
- Placeholder art; in "play" the dog can run through the player; facing north hides a carried basket.
- Progress is lost on reload (on purpose); only こわさ is remembered per device.

## Next Steps
1. Play-test chapter 1 (self, then a class): monster frequency on gentle, hiding clarity, whether students read the diary and
   letter before guessing, wording of documents and remarks.
2. Phase 2 per `SPEC.md`: first floor via the stair gate (floor 1 rooms, musician/artist/scientist, monster on stairs).
3. Phase 3: basement and the cooperative finale. Consider sessionStorage save before chapters get longer.

## Codex / Delegated Work
None in flight. The phase-1 simulation run (chain 7f37a755) was reviewed and accepted.
