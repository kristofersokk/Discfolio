# 01: Keep extra builds under .builds

**Type:** implementation

**What to build:** Every Next build other than `.next` lives under `.builds/<name>`, so the project root holds only `.next`. `DISCFOLIO_NEXT_DIST_DIR` takes a build name, which `next.config.ts` turns into `.builds/<name>`; demo mode, the browser test server, the test setup and the component gallery test pass names. `.gitignore` and `tsconfig.isolated.json` cover `.builds/` with one pattern each, and the development docs name it. See the [spec](../spec.md).

**Blocked by:** None

**Status:** resolved

- [x] A build name maps to `.builds/<name>`; a path or a name other than lowercase letters and hyphens is refused, tested through the Next config.
- [x] Demo mode builds into `.builds/demo`, browser tests into `.builds/test`, and the component gallery test into its own names under `.builds/`.
- [x] `.gitignore` and `tsconfig.isolated.json` each have one `.builds/` pattern in place of the four `.next-*` entries.
- [x] The root `.next-demo`, `.next-test`, `.next-gallery` and `.next-prod` folders are deleted in the worktree, and the Answer gives the user the one-line command to delete them in the main folder.
- [x] `npm run demo` still starts, and the browser and demo tests pass.

## Answer

`DISCFOLIO_NEXT_DIST_DIR` now takes a build name (`/^[a-z-]+$/`), and `next.config.ts` builds into `.builds/<name>`: `demo` for demo mode, `test` for browser tests, `gallery` and `prod` for the component gallery test. `tests/next-config.test.ts` covers the rule. `.gitignore`, `tsconfig.isolated.json` and `.dockerignore` each have one `.builds` entry.

**Finding:** the app tests that copy the app into a temporary project (`browser.app`, `artist-browser.app`) now copy `.gitignore` too. Without it, Tailwind scans `.builds/` there and these tests time out; the same tests passed with the old folder name. A test that copies the app must copy `.gitignore`.

The worktree had no root `.next-*` folders to delete. To delete them in the main folder, run this there:

    rm -rf .next-demo .next-test .next-gallery .next-prod

(PowerShell: `Remove-Item -Recurse -Force -ErrorAction SilentlyContinue .next-demo, .next-test, .next-gallery, .next-prod`)

Checks: all 48 app tests, `npm run check:normal` and a manual `npm run demo` start and stop passed.
