# 07: Pick every changed browser test on Linux

**Type:** bug

**What to build:** `npm run test:linux -- --changed` runs every browser test that differs from `main`. `changedBrowserTests` in `scripts/linux-tests.mjs` takes only names that end in `-browser.app.test.ts`, so it silently skips `tests/browser.app.test.ts` and `tests/sheet.app.test.ts`, which need a browser too. Found in the last checks of [epic 41](../../41-album-wishes-and-direct-wishlist/spec.md), which had changed the first one. See the [spec](../spec.md).

**Blocked by:** None

**Status:** resolved

- [x] Every changed test that needs a browser is picked, whatever its name is. The rule is the one that decides elsewhere what an app test is, not a second list of names.
- [x] `docs/development.md` and the conventions describe what is picked.

## Answer

`--changed` picks every changed app test (`*.app.test.ts`), by the one test
`isAppTest` in `scripts/apptest-check.mjs`, which the app test guard and the
choice of the test build use too. That takes in every browser test, whatever its
name, and also the few app tests that need no browser, which now run on Linux
when they differ from `main`. `changedBrowserTests` is now `changedAppTests`.

Seen failing first, in `tests/linux-tests.test.ts`: the list lacked
`tests/browser.app.test.ts` and `tests/sheet.app.test.ts`, and the command said
"No browser test differs from main" where "No app test" was expected. The
expected message in `tests/check-wait.test.ts` changed with it.

Removed: the assertion that `demo-mode.app.test.ts`, an app test without a
browser, is left out, since app tests are now what is picked. `library.test.ts`
still shows that other tests are left out.
