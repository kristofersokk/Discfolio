# 08: Adding a Release to the Library removes its wish

**Type:** implementation

**What to build:** When a collector adds a Release to the Library, any wish for that exact Release is removed from the Wishlist, so the same Release is never both owned and wanted (user decision, 2026-12-23). This replaces the glossary's "an edition or release can be on the wishlist and in the Library" for exact Releases. The rule holds wherever a Release is added to the Library: the Release row's Library button from ticket 04, and the collection dialog. A wish for a whole Edition, not an exact Release, is kept.

**Blocked by:** 04: Act on Releases from their rows.

**Status:** resolved

- [x] Adding an exact Release to the Library removes the wish for that exact Release in the same save, on the server, so every path follows the rule.
- [x] A wish for the Edition as a whole is kept.
- [x] The Release row's buttons and the sidebar counts update without a reload.
- [x] The glossary entries for **Wishlist** and **Library** state the rule.
- [x] Tests: adding a wished Release to the Library from its row, and from the collection dialog, leaves it in the Library only. An Edition wish survives adding one of its Releases.
- [x] Demo-mode screenshots of the row before and after, at desktop and mobile widths, recorded in the Answer.

## Answer

- `saveEditionSelections` (`src/library/selections.ts`) removes the exact
  wish for each Release it adds to the Library, in the same transaction as
  the new Copy. The row buttons and the collection dialog both save through
  it, so both follow the rule. Wishes for a whole Edition are kept.
- A Release is never both owned and wanted (user decision, 2026-12-23,
  from the epic review): wishing for a Release in the Library is refused.
  The server refuses it from rows and the collection dialog. The desktop
  Wishlist button, the phone menu's "Add to Wishlist" and the Wishlist
  dialog's choice are disabled on owned Releases, with "Already in your
  Library" as the reason.
- A Release wished for and owned before these rules keeps its wish until
  the collector removes it. The dialog's "Remove … from Wishlist" choice
  appears only for those Releases. A Release being added gets no choice,
  since its wish is always removed.
- The client already applies the saved state the server returns, so the
  row's buttons, phone marks and navigation counts update without a reload.
- The glossary's **Library** and **Wishlist** entries state both rules.
- Tests:
    - `tests/exact-release-selections.test.ts`: adding one of two wished
      Releases leaves only the other one's wish, and the Edition wish and
      its Formats stay.
    - `tests/release-row-actions-browser.test.ts`: adding a wished Release
      from its row turns Library on and Wishlist off, and the Wishlist count
      drops by one. Choosing a wished Release in the collection dialog shows
      no wish choice, and saving leaves it in the Library only. The file's
      app startup is now a shared `withDemoApp` helper.
    - `tests/release-row-changes.test.ts` (review fixes): a Release in the
      Library cannot be wished for, from a row or the dialog. The browser
      test checks the disabled button and menu item and their reason.

### Screenshots

Demo mode, the wished 1985 US CD of No Jacket Required before and after
adding it to the Library, at 1280 and 390 px wide, outlined in red:
[desktop before](../screenshots/12-08/12-08-final-desktop-before.png),
[desktop after](../screenshots/12-08/12-08-final-desktop-after.png),
[mobile before](../screenshots/12-08/12-08-final-mobile-before.png) and
[mobile after](../screenshots/12-08/12-08-final-mobile-after.png).
