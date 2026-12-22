# 03: Correct derived Editions: move a Release, rename an Edition, undo

**Type:** implementation

**What to build:** A collector can move a Release into a different Edition (including out of the Unknown edition) and rename an Edition. These corrections are stored separately from derived values, are applied after every derivation and win over it, and can be removed to go back to the derived result.

**Blocked by:** 02: Name and order derived Editions.

**Status:** claimed

- [x] Store a Release-move correction per Release MBID and a rename correction per Edition (ADR 0002).
- [x] Apply corrections after derivation on every refresh; removing a correction restores the derived result.
- [x] Album page controls to move a Release, rename an Edition and undo each correction.
- [x] Route tests: a moved Release and a renamed Edition survive a refresh, and undoing them restores the derived result; a Copy naming a moved Release follows it.
- [x] A browser test covers moving a Release and renaming an Edition.
- [ ] Move a Release to a new, collector-made Edition, named by the collector.

## Answer

- **Reopened.** The user added: move a Release to a new, collector-made
  Edition, named by the collector. Its design is being prototyped; the
  rest of this Answer describes the work done before.

- **Model (ADR 0002).** A rename is the Edition's nullable
  `corrected_name`; the derived `name` stays stored beside it, and an
  Edition shows `correctedName ?? name`. A move is a `release_moves` row per
  Release MBID naming the Edition it puts the Release in. Both were added
  to the baseline migration in place. Undoing deletes the correction.
- **When they apply.** `deriveEditions` derives groups and names as
  before, then applies every move, so moves win on every discovery page,
  refresh and correction. A move to the Edition the Release is derived
  into anyway is deleted, as it corrects nothing.
- **Identity and naming.** Moved Releases are not counted when groups are
  matched to stored Editions, so a move never decides which group keeps an
  Edition's id. Renames take no part in derivation: the derived name still
  drives same-name disambiguation and the "stored Edition of its kind and
  name" identity rule. Copies and wishes naming a Release follow it to its
  corrected Edition. An Edition emptied by a move is removed unless a Copy
  or wish keeps it, as before. Order uses the shown name within the
  derived kind, so a renamed Standard edition still comes first, and the
  Library shows a renamed Standard edition's name.
- **Renames.** Names are trimmed, 1 to 100 characters; a name another
  Edition of the Album shows (case-insensitively) is refused with 400 and
  the reason; the derived name clears the rename.
- **Routes.** `PUT`/`DELETE /api/albums/{id}/releases/{releaseId}/edition`
  (`{editionId}`) and `PUT`/`DELETE /api/albums/{id}/editions/{editionId}`
  (`{name}`). Both return the Editions, each with `derivedName` and
  `movedReleaseIds`; Releases have `editionMoved`.
- **Design (chosen by the user: candidate A of three, menus and
  dialogs).** The Release "⋯" menu has "Move to another Edition…", which
  opens a dialog of Edition rows with a radio each (the current one marked,
  plain rows with a tinted selected row, no nested borders), and "Undo move
  to …" while moved. The Edition "⋯" menu has "Rename Edition…", a dialog
  with the name field and the derived name as its hint, and "Restore
  derived name (…)" while renamed. A moved Release's Edition chip adds
  "· moved" ("moved here by you" for screen readers); a renamed Edition
  shows "Renamed by you · derived name: …" under its name, and its metadata
  shows the derived name and the user's. A refused name stays in the field
  with an alert below it; a failed undo shows beside its card. Focus
  returns to the menu button after each dialog. Rejected: B, inline
  editing (the Edition chip as a move menu and a pencil beside each
  Edition name), and C, an "Edit Editions" mode with fields and selects.
- **Tests.** Route tests in `tests/derived-editions.test.ts`; the browser
  test `tests/edition-corrections-browser.test.ts` moves a Release out of
  the Unknown edition, reloads, undoes it, refuses a duplicate name,
  renames an Edition and restores its derived name.
- **Code review.** Fixed: a tie between groups for a stored Edition now
  goes to the group of its own kind, so a Copy on the Unknown edition keeps
  its kind; the Album page drops Editions responses older than its latest
  update. A reported stale Release chip was already handled, as each
  Release takes its Edition from the Editions list. A Standard edition
  turning into another kind is follow-up 05.
- **Follow-ups:** [09](./09-keep-a-rename-when-its-edition-is-removed.md),
  [10](./10-tell-apart-a-derived-name-that-matches-a-rename.md),
  [11](./11-count-tracks-not-recordings-in-edition-names.md),
  [12](./12-keep-derivation-from-removing-an-edition-being-saved.md).

## Comments

- Data and routes are built (branch `ticket/11-03`): an Edition's
  `corrected_name` and a `release_moves` row per Release MBID, applied in
  `deriveEditions`. `PUT`/`DELETE /api/albums/{id}/releases/{releaseId}/edition`
  moves a Release or undoes the move; `PUT`/`DELETE /api/albums/{id}/editions/{editionId}`
  renames an Edition or undoes the rename. Both return the Editions, each
  with its `derivedName` and `movedReleaseIds`.
- The Album page controls wait for the user's choice between three
  TEMPORARY candidates, switched with `?correctionView=a|b|c`: A, actions
  in the "⋯" menus with dialogs; B, inline editing (the Edition chip is a
  move menu, a pencil renames in place, Undo beside the corrected value);
  C, an "Edit Editions" mode with name fields and an Edition select per
  Release. The browser test follows the chosen design.
