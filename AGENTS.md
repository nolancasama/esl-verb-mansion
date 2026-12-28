# Verb Mansion - how to work here

Read `SPEC.md` (what to build) and `DESIGN_DECISIONS.md` (why). `src/language/types.ts` is the contract between language and game.
No network requests or extra runtime dependencies. Textures are generated on canvases at start-up; optimised original local asset files are allowed when a look needs them (never downloaded at run time, no third-party assets without the user's licence check). Rooms, objects, remarks, lighting and discoveries are data. Visual direction and budgets: `DESIGN_DECISIONS.md` (2026-12-28).

## Testing
Port 4185 (worktrees 4285). Browser runs go through the npm scripts (machine-wide test lock, GPU Chromium).
- `npm test`: unit tests (on this Windows PC run from PowerShell, not Git Bash)
- `npm run e2e`: functional; `npm run e2e:visual`: screenshots to `shots/`; `npm run e2e:perf`: draw-call/triangle budgets

| Source | Tests |
|---|---|
| `src/language/` | `src/language/*.test.ts` |
| `src/data/`, `src/sim/` | `src/sim/*.test.ts` via `npm test` (puzzles: `src/sim/puzzles.test.ts`); functional `tests/e2e/mansion.spec.ts` |
| `src/main.ts`, `src/ui/`, `src/audio/` | functional `tests/e2e/mansion.spec.ts` via `npm run e2e` |
| investigation (look/read, reader, journal, locks) | `tests/e2e/investigation.spec.ts`; evidence `tests/visual/investigation.spec.ts` |
| `src/view/`, layout/poses/UI appearance | `tests/visual/shots.spec.ts` via `npm run e2e:visual`; `tests/perf/budget.spec.ts` via `npm run e2e:perf` |
| shared simulation/input/rendering changes | functional `npm run e2e` plus relevant visual/perf tiers |

`npm run build` typechecks source and all browser specifications. For controller-owned
acceptance tasks, run only the explicitly assigned validation commands; the controller
runs browser tiers. Evidence capture writes screenshots and semantic/renderer JSON
sidecars to `shots/` without updating pixel baselines.
