# 09: Fix the flaky Artist scroll restoration

**Type:** follow-up

Found while checking 02. `tests/artist-browser.test.ts` ("unified search
finds Artists and preserves browser search behavior") times out about half the
time at its second scroll-restoration check (around line 1067), after clicking
**Back** while the saved-status requests are held. It fails the same way on
the integration branch before 02 (2 of 3 runs there, 4 of 7 runs with 02), so
the squash did not cause it.

**Blocked by:** None.

**Status:** resolved

- [x] Find why the Discography card does not return to its old position, and
      make the test, or the scroll restoration, deterministic.

## Answer

- **The app was wrong, not just the test.** Returning to a scrolled Artist
  page restored the remembered scroll position only at fixed moments: a
  layout effect on mount, 50ms timers after mount, and one last restore 50ms
  after saved album status loaded, which then stopped restoring. Layout that
  changed after the last restore was never corrected. The Artist image
  (44px above the Discography), the eligibility status line (wraps to two
  lines at narrow widths) and the saved status badges all change the page
  height at times that depend on load. People with a slow Artist image hit
  the same thing: the Album they came back to sat in the wrong place.
- **Evidence.**
    - In-page logging of `scrollTo` calls and DOM changes showed the
      Discography height changing at 1980, 2004, 2048, 2024, 2049 and 2032px
      after Back, and the card's position depending on whether the last
      restore came after the last of those changes.
    - Holding the Artist image response until after saved album status had
      loaded failed the check every run (card at 65px instead of 110px),
      with the same timeout at the same line as the reported flake.
    - Alone, the test passed every run on this machine; it failed only under
      load, such as 3 or 6 copies in parallel. Failures hit this check or the
      third one, which expects `scrollY` back at the old position while
      saved status is held.
- **Bisect.** The flake predates
  `75c2836` (07/02). With 3 runs in parallel, `75c2836^` failed 1 of 6 runs,
  at the third check; `75c2836` failed 2 of 6, once at each check. That
  commit's layout-effect restore did not cause the race; the timed restores
  did, and they are older.
- **Fix.** `src/app/artists/[id]/discography.tsx` replaces the restore after
  saved album status and the restore after the catalog completes with a
  `ResizeObserver` on the Artist page. It reapplies the remembered position
  after every resize until the person scrolls, clicks, touches or types,
  which already cancel the restore. The mount layout effect from 07/02 and
  the mount timers stay.
- **Regression test.** `tests/artist-browser.test.ts` holds the Artist image
  until saved album status has loaded, then checks that the card returns to
  its old position. It failed every run before the fix.
- **07/04.** A separate cause. Its Edition picker test times out waiting
  for the Album actions button after `page.reload()` on an Album detail,
  which does not involve Artist scroll restoration. Its comment's mention of
  this Artist test is explained here; 07/04 stays open.
