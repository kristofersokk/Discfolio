# 07: Pick every changed browser test on Linux

**Type:** bug

**What to build:** `npm run test:linux -- --changed` runs every browser test that differs from `main`. `changedBrowserTests` in `scripts/linux-tests.mjs` takes only names that end in `-browser.app.test.ts`, so it silently skips `tests/browser.app.test.ts` and `tests/sheet.app.test.ts`, which need a browser too. Found in the last checks of [epic 41](../../41-album-wishes-and-direct-wishlist/spec.md), which had changed the first one. See the [spec](../spec.md).

**Blocked by:** None

**Status:** ready-for-agent

- [ ] Every changed test that needs a browser is picked, whatever its name is. The rule is the one that decides elsewhere what an app test is, not a second list of names.
- [ ] `docs/development.md` and the conventions describe what is picked.
