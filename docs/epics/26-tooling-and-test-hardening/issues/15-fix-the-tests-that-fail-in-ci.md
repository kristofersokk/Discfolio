# 15: Fix the two tests that fail in CI

**Type:** implementation

**What to build:** `npm test` passes on Linux. Every CI run on `main` since 14:22 on 2026-12-26 failed in it, while it passes on Windows. The run of `dde2165` names two tests:

- `tests/branch-guard.test.ts`, "reads comments, subshells, redirections and PowerShell blocks": one PowerShell case uses the Windows path `\repo`, which Linux does not read as a folder separator. The guard itself works on Windows.
- `tests/artist-browser.app.test.ts`, "unified search finds Artists and preserves browser search behavior": "Artist results overflows at 320px". The cause is not known. Either the page is too wide with Linux fonts, which is a bug in the page, or the test measures before the layout settles.

**Blocked by:** None

**Status:** ready-for-agent

- [ ] The branch guard test passes on Linux, and Windows still tests the backslash path.
- [ ] The overflow is reproduced on Linux before anything is changed, and the Answer names its cause.
- [ ] The cause is fixed where it lies, in the page or in the test. The check that nothing overflows is not weakened.
- [ ] The Answer names the Linux environment the tests ran in, and says that the first CI run after the next push is still to be looked at.
