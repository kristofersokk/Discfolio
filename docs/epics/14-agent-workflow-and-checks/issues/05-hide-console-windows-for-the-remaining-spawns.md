# 05: Hide console windows for the remaining spawns

**Type:** implementation

**What to build:** These spawns lack `windowsHide: true`, which the conventions now require: `scripts/check-standalone.mjs` (~77), `scripts/start-standalone.mjs` (~14), `tests/browser.test.ts` (~289, ~1753), `tests/artist-browser.test.ts` (~395), `tests/artwork-transition-browser.test.ts` (~35) and `tests/browser-test-server.test.ts` (~14, ~29).

**Blocked by:** None

**Status:** needs-triage

- [ ] Every `spawn`, `spawnSync` and `execFile` call in `scripts/` and `tests/` passes `windowsHide: true`.
