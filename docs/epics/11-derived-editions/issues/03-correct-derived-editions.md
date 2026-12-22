# 03: Correct derived Editions: move a Release, rename an Edition, undo

**Type:** implementation

**What to build:** A collector can move a Release into a different Edition (including out of the Unknown edition) and rename an Edition. These corrections are stored separately from derived values, are applied after every derivation and win over it, and can be removed to go back to the derived result.

**Blocked by:** 02: Name and order derived Editions.

**Status:** resolved

- [x] Store a Release-move correction per Release MBID and a rename correction per Edition (ADR 0002).
- [x] Apply corrections after derivation on every refresh; removing a correction restores the derived result.
- [x] Album page controls to move a Release, rename an Edition and undo each correction.
- [x] Route tests: a moved Release and a renamed Edition survive a refresh, and undoing them restores the derived result; a Copy naming a moved Release follows it.
- [x] A browser test covers moving a Release and renaming an Edition.
- [x] Move a Release to a new, collector-made Edition, named by the collector.

## Answer

- **Model (ADR 0002).** A rename is the Edition's nullable
  `corrected_name`; the derived `name` stays stored beside it, and an
  Edition shows `correctedName ?? name`. A move is a `release_moves` row per
  Release MBID naming the Edition it puts the Release in. Both were added
  to the baseline migration in place. Undoing deletes the correction.
- **Collector-made Editions (added on reopening).** An `editions` row of
  kind `collector`, added to the baseline migration's kind check in place,
  is itself a correction: its `name` is the collector's, and it holds only
  the Releases moved into it through ordinary `release_moves` rows.
  Derivation leaves it out of identity matching and never renames or
  removes it, so moves into it always win and it stays, emptied, after
  its last Release is moved out. It is ordered after the named Editions
  and before Expanded and Unknown, alphabetically among its kind. Its
  name follows the rename rules below, and a rename replaces it (there is
  no derived name to restore). It is deleted only by the collector, and
  only while no Release, Copy or wish uses it (409 otherwise, 400 for a
  derived Edition).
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
  (`{editionId}`); `PUT`/`DELETE /api/albums/{id}/editions/{editionId}/name`
  (`{name}`); `POST /api/albums/{id}/editions` (`{releaseId, name}`, 201)
  makes a collector-made Edition with the Release moved in; `DELETE
  /api/albums/{id}/editions/{editionId}` deletes one. All return the
  Editions, each with `derivedName` and `movedReleaseIds`; Releases have
  `editionMoved`.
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
- **Design of the reopened round (chosen by the user: variant A of
  three).** The Move dialog's last option is "New Edition…" ("Make an
  Edition with your own name"); choosing it shows a Name field indented
  inside its tinted row, and the button becomes "Make Edition and move".
  The collector-made Edition's card says "Made by you", its metadata
  names the collector as the name's source, and its "⋯" menu has
  "Delete" only while nothing uses it. The same round shortened the
  visible menu labels ("Move to Edition…", "Undo move", "View in
  MusicBrainz", "Rename…", "Restore name", "Edit Library selections",
  "Edit Wishlist selections") while accessible names keep the full
  context, set the menus and correction dialogs in the theme's smaller
  text (14px, 18px titles), and shows each dialog subsection as a group:
  a `fieldset` and `legend` with a heading style, a faint tint and no
  border. Rejected: B, a "+ New Edition…" button opening a naming step,
  and C, an always-visible "Or put it in a new Edition" field below the
  options.
- **Accessibility.** Choosing "New Edition…" by click or Space moves
  focus to its field ("New Edition name"); arrowing through the options
  does not, so the collector can arrow back. A missing or taken name is
  announced as an alert and marks the field invalid. Deleting moves focus
  to the Editions heading.
- **Tests.** Route tests in `tests/derived-editions.test.ts`; the browser
  test `tests/edition-corrections-browser.test.ts` moves a Release out of
  the Unknown edition, reloads, undoes it, refuses a duplicate name,
  renames an Edition and restores its derived name, then makes an Edition
  from the Move dialog (an empty and a taken name refused), keeps it
  through a reload, and deletes it once emptied.
- **Code review.** Fixed: a tie between groups for a stored Edition now
  goes to the group of its own kind, so a Copy on the Unknown edition keeps
  its kind; the Album page drops Editions responses older than its latest
  update. A reported stale Release chip was already handled, as each
  Release takes its Edition from the Editions list. A Standard edition
  turning into another kind is follow-up 05. In the reopened round:
  arrowing onto "New Edition…" no longer pulls focus into its field, the
  field's name says what it names, and a card's rename and delete errors
  no longer hide each other. A later derived name matching a
  collector-made name is added to follow-up 10.
- **Epic review.** Fixed: a new named or Expanded group no longer takes
  and renames an emptied Unknown edition that a Copy or wish keeps (see
  01's and 02's Answers). Kept and documented in `deriveEditions`: a
  derived Edition that holds only Releases moved into it has no group of
  its own, so its derived name, kind and track count stay those of the
  group it last held; deriving them from the moved Releases would let
  corrections drive derivation, against the identity rule above, and a
  later group of its kind and name takes it again. The correction routes
  share one helper (`src/app/api/albums/[id]/edition-correction-route.ts`)
  that parses the body first, then the path IDs ("Invalid Album ID.",
  "Invalid Release ID.", "Invalid Edition ID."), and maps `LibraryError`s.
  The dialogs share their submit state and footer, the undo, restore and
  delete menu items one component, and the Move dialog's choice is a
  `MoveTarget` union rather than a sentinel radio value. The Rename
  dialog's field is a labelled group, and busy labels end in "…". The
  visuals are unchanged.
- **Follow-ups:** [09](./09-keep-a-rename-when-its-edition-is-removed.md),
  [10](./10-tell-apart-a-derived-name-that-matches-a-rename.md),
  [11](./11-count-tracks-not-recordings-in-edition-names.md),
  [12](./12-keep-derivation-from-removing-an-edition-being-saved.md).

## Comments

- Reopened by the user to move a Release to a new, collector-made
  Edition. Three prototype placements of "New Edition…" were shown at
  1280px and 390px; the user chose A, the last radio option, and approved
  the shorter labels, smaller text and grouped subsections. Built on
  branch `ticket/11-03`.
