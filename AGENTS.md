# Verb Mansion - how to work here

Read `SPEC.md` (what to build) and `DESIGN_DECISIONS.md` (why). `src/language/types.ts` is the contract between language and game.
No network requests, asset files or extra runtime dependencies. Rooms, objects, remarks and discoveries are data.

## Testing
Port 4185 (worktrees 4285). Browser runs go through the npm scripts (machine-wide test lock, GPU Chromium).
- `npm test`: unit tests (on this Windows PC run from PowerShell, not Git Bash)
- `npm run e2e`: functional; `npm run e2e:visual`: screenshots to `shots/`; `npm run e2e:perf`: draw-call/triangle budgets

| Source | Tests |
|---|---|
| `src/language/` | `src/language/*.test.ts` |
| everything else | `npm run e2e` |
