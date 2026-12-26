# 15: Fix the two tests that fail in CI

**Type:** implementation

**What to build:** `npm test` passes on Linux. Every CI run on `main` since 14:22 on 2026-12-26 failed in it, while it passes on Windows. The run of `dde2165` names two tests:

- `tests/branch-guard.test.ts`, "reads comments, subshells, redirections and PowerShell blocks": one PowerShell case uses the Windows path `\repo`, which Linux does not read as a folder separator. The guard itself works on Windows.
- `tests/artist-browser.app.test.ts`, "unified search finds Artists and preserves browser search behavior": "Artist results overflows at 320px". The cause is not known. Either the page is too wide with Linux fonts, which is a bug in the page, or the test measures before the layout settles.

**Blocked by:** None

**Status:** resolved

- [x] The branch guard test passes on Linux, and Windows still tests the backslash path.
- [x] The overflow is reproduced on Linux before anything is changed, and the Answer names its cause.
- [x] The cause is fixed where it lies, in the page or in the test. The check that nothing overflows is not weakened.
- [x] The Answer names the Linux environment the tests ran in, and says that the first CI run after the next push is still to be looked at.

## Answer

Both causes are in the tests, so the page is unchanged.

**Branch guard.** The PowerShell block case uses `\repo` on Windows and `/repo` elsewhere, so both systems still test the block.

**Overflow.** The page is not too wide with Linux fonts. The search that shows the long Artist also searches Albums, on the real server, and its answer replaces the long Album still in the list. `@formkit/auto-animate` animates the replaced card out for 160 ms at the position and size it last measured. When the answer comes soon after the window went from 1280px to 320px, those are still the old ones, and the page is 584px wide until the card is gone. The test measured while that ran, because it waited for the Artist result only.

- It was reproduced before the fix. The plain test passed 25 times out of 25 on Linux, because there the Album answer came after the whole check. With the real answer held and released 0 to 20 ms after the Artist result showed, it failed with the message from CI, "Artist results overflows at 320px"; 50 ms gave the same at 640px, and 100 ms at 768px. The check stops at the first width that fails.
- That CI fails through this timing is inferred from the same message at the same place. The CI logs could not be read without signing in to GitHub.
- The test now waits until the replaced Album card is gone before it checks the widths. The check itself is the same, at the same four widths. With the fix, all four of those timings pass.
- The brief overflow in the page is recorded in [16](./16-keep-a-leaving-card-inside-a-narrower-window.md).

**Environment.** The user's WSL distribution named Ubuntu-20.04, which reports Ubuntu 22.04.5, with Node.js 26.15.1 and Playwright's Chromium 160.0.8195.19. The whole `npm test`, limited to 4 cores, passed there with both fixes: 572 passed and 1 skipped. CI runs `ubuntu-latest`, whose fonts and speed can differ, so the first CI run after the next push is still to be looked at.
