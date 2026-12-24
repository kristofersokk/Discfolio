# 05: Hide console windows for the remaining spawns

**Type:** implementation

**What to build:** These spawns lack `windowsHide: true`, which the conventions now require: `scripts/check-standalone.mjs` (~77), `scripts/start-standalone.mjs` (~14), `tests/browser.test.ts` (~289, ~1753), `tests/artist-browser.test.ts` (~395), `tests/artwork-transition-browser.test.ts` (~35) and `tests/browser-test-server.test.ts` (~14, ~29).

**Blocked by:** None

**Status:** resolved

- [x] Every `spawn`, `spawnSync` and `execFile` call in `scripts/` and `tests/` passes `windowsHide: true`.

## Answer

Resolved by [16/02](../../16-retro-findings-checks-and-design-rounds/issues/02-check-windowshide-on-spawns.md): all listed spawns, and the others the new `npm run windowshide:check` found, now pass `windowsHide: true`.
