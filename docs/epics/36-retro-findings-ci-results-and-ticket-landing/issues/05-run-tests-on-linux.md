# 05: Run tests on Linux from Windows

**Type:** implementation

**What to build:** `npm run test:linux -- <test files>` runs test files in WSL. At least three agents set this up by hand in the run of epics 35, 33 and 26, and tests that run only on Linux ran first in CI. See the [spec](../spec.md) and the Answer of [26/15](../../26-tooling-and-test-hardening/issues/15-fix-the-tests-that-fail-in-ci.md), which did it by hand.

**Blocked by:** None

**Status:** resolved

- [x] The worktree's tracked and new files are copied into a folder of its own in the WSL file system, never a `.env` file, and the copy is removed afterwards, also when the tests fail.
- [x] Node.js in the version of `.nvmrc` and Playwright's Chromium come from a cache folder in the WSL home. Nothing is installed system-wide, and missing system packages are named, not installed.
- [x] It works whatever the login shell is, and the exit code is that of the tests. Without WSL it fails with a clear message.
- [x] It takes its turn with full checks, so that tests do not overlap.
- [x] [Development](../../../development.md) describes it, and [Check levels](../../../conventions/implementer.md#check-levels) says to use it for code or tests that behave differently on Linux.
- [x] The Answer records a real run of `tests/processes.test.ts` and of one app test.

## Answer

`npm run test:linux -- <test files>` is `scripts/linux-tests.mjs` on Windows, which starts `scripts/linux-tests.sh` in WSL.

- **Copy.** Git in WSL reads the listed files from the worktree into a new repository in `/tmp/discfolio-linux-*` and checks them out there, so the copy has the line endings and file modes of a checkout in CI. Paths with a part that starts with `.env` are left out of the list, `.env.example` included.
- **Cleanup.** The script removes the copy when it ends, and first stops every process that works in it. Its input stays open while the Windows side lives, so stopping that, even by force, ends the tests too. Only a stop of the whole WSL machine would leave the copy.
- **Cache.** `~/.cache/discfolio-linux-tests` holds Node.js, Chromium and npm's cache. `node_modules` is installed for each run, in 10 to 16 seconds.
- **System packages.** Missing programs are named before anything is copied. For an app test, Chromium is started once before the test build. If it does not start, Playwright lists the missing packages, the recommended fonts included.
- **Turn.** It takes the lock of the full check. A run waited for the check of another epic and started after it.

**Seen failing.** `tests/linux-tests.test.ts` failed as a whole, because `scripts/linux-tests.mjs` did not exist. The part in WSL has no automated test; it was checked with the runs below.

**Real runs**, in the distribution named Ubuntu-20.04 (Ubuntu 22.04, login shell fish), with Node.js 26.15.1 and Chromium 160.0.8195.19:

- `tests/processes.test.ts`: 9 passed, in 27 seconds with the download of Node.js.
- `tests/artist-browser.app.test.ts`: 1 passed, in 2 minutes 9 seconds with the download of Chromium. The test itself took 78 seconds.
- `tests/worktree-clean.test.ts` and `tests/ticket-land.test.ts`, new in this epic and until then run only on Windows: 35 passed, in 18 seconds.
- A test made to fail, which left a detached process: exit code 1, with the process and the copy gone.
- The command killed with its process tree right after the copy, while it installed packages, and while the tests started: the copy and the processes were gone within 4 seconds.
- A missing program and a missing library of Chromium, both simulated: exit code 1 with the packages named, and no test run.

No system package was missing for the app tests. This WSL lacks fonts that CI installs, so text widths can differ from CI.
