# 02: Fix the shared Album artwork transition when returning to a scrolled Artist page

**Type:** fix

**What to fix:** During ticket 01 validation, `npm test` failed one browser
test, both with the ticket's changes and on the unchanged
`integration/07-path-alias-imports` base. Find out whether the test or the
application is wrong, and make `npm test` pass from a clean checkout.

**Blocked by:** None.

**Status:** resolved

## Findings to triage

- `tests/artwork-transition-browser.test.ts`, test "the clicked Album artwork
  participates in navigation to its detail", fails every time (three runs with
  the change, one run on the base without it) on Windows 11 with Node.js
  26.15.1.
- The failing assertion expects `data-transition-animations` on `<html>` to
  contain `view-transition-new(album-00000000-0000-0000-0000-000000000002)`.
  The recorded animations contain `view-transition-old(album-…-0002)` but no
  matching `view-transition-new(album-…-0002)`:

    ```
    ["::view-transition-group(page-content)","::view-transition-old(root)",
     "::view-transition-new(page-content)","::view-transition-new(page-content)",
     "::view-transition-old(page-content)","::view-transition-old(page-content)",
     "::view-transition-old(album-00000000-0000-0000-0000-000000000002)",
     "::view-transition-group(root)","::view-transition"]
    ```

- All other 138 tests pass.

## Answer

- **The app was wrong.** Going Back from an Album detail to an Artist page
  that had been scrolled to reach the Album lost the shared artwork
  transition. The test only exposed this where the Artist page is taller
  than the viewport. On this Windows machine Album 2 sat below the 720px
  fold, so Playwright scrolled the page 233px to click it.
- **Root cause.** React drops the `view-transition-name` from an entering
  `<ViewTransition>` whose host elements are outside the viewport
  (`commitEnterViewTransitions` in `react-dom`). It measures this in the
  after-mutation phase, which runs after layout effects. The Artist page
  restored its scroll position only from 50ms timers, so at measurement time
  the page was at `scrollY=0` and the artwork sat at y≈743, below the fold.
  The old artwork was named and the new one was not. Instrumenting the
  transition showed `scrollY=0` and no named `album-…0002` element on the new
  Artist page. The Back link also left scrolling to Next.js, whose
  `InnerScrollHandler` layout effect scrolls to the top when the page's top
  is above the viewport. Restoring the scroll in a layout effect alone
  therefore did not help (verified).
- **Fix.**
    - `src/app/artists/[id]/discography.tsx` restores the remembered scroll
      position in a `useLayoutEffect` on mount, before React measures the
      transition. The existing timers still reapply it after late layout
      shifts.
    - `src/app/albums/[id]/detail.tsx` sets `scroll={false}` on the Back link
      when it returns to an Artist page, because that page restores its own
      scroll. Both changes are needed: reverting either one turns the test
      red again.
- **Regression test.** The test now shrinks the viewport to 480px before
  visiting the Artist page and asserts that reaching Album 2 scrolls the
  page, so the scenario no longer depends on font metrics. It failed before
  the fix with the original symptom and passed five consecutive runs after
  it.
