# 05: Run tests on Linux from Windows

**Type:** implementation

**What to build:** `npm run test:linux -- <test files>` runs test files in WSL. At least three agents set this up by hand in the run of epics 35, 33 and 26, and tests that run only on Linux ran first in CI. See the [spec](../spec.md) and the Answer of [26/15](../../26-tooling-and-test-hardening/issues/15-fix-the-tests-that-fail-in-ci.md), which did it by hand.

**Blocked by:** None

**Status:** ready-for-agent

- [ ] The worktree's tracked and new files are copied into a folder of its own in the WSL file system, never a `.env` file, and the copy is removed afterwards, also when the tests fail.
- [ ] Node.js in the version of `.nvmrc` and Playwright's Chromium come from a cache folder in the WSL home. Nothing is installed system-wide, and missing system packages are named, not installed.
- [ ] It works whatever the login shell is, and the exit code is that of the tests. Without WSL it fails with a clear message.
- [ ] It takes its turn with full checks, so that tests do not overlap.
- [ ] [Development](../../../development.md) describes it, and [Check levels](../../../conventions/implementer.md#check-levels) says to use it for code or tests that behave differently on Linux.
- [ ] The Answer records a real run of `tests/processes.test.ts` and of one app test.
