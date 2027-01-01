# 02: Confirm in Discfolio's own dialog

**Type:** implementation

**What to build:** Every confirmation that now uses the browser's dialog uses one shared confirmation dialog in the design chosen in 01, and says what really happens. See the [spec](../spec.md).

**Blocked by:** 01

**Status:** resolved

- [x] Removing Copies and discarding unsaved edits are confirmed in the shared dialog. It names what is removed, and its button names the action.
- [x] Cancel and Escape change nothing. The focus goes back to the control that asked, also when the dialog opened from the Library dialog, which stays open with its choices.
- [x] No text, server message or comment says that removing the last entry deletes Album data. A test shows that an Album's details, a renamed Edition and a moved Release are still there after the last entry is removed and the Album is added again.
- [x] The roadmap says that this data is kept.
- [x] A lint rule refuses `alert`, `confirm` and `prompt` of the browser, and `docs/conventions/ui.md` has the rule.
- [x] The dialog is shown in the component gallery.

## Answer

Every confirmation now opens the shared `ConfirmationDialog`
(`src/components/organisms/confirmation-dialog.tsx`), asked through its
`useConfirmation` hook. Its texts come from
`src/library/collection-confirmations.ts`. The selections answer now lists each
Edition's Copies with their Release and Formats, so that the rows and the count
on the button are exact, also for Copies whose Release another Album lists now.
Oxlint's `no-alert` refuses the browser's dialogs.

- Album, with the Copies of two Editions: [1280 wide](../screenshots/41-02/confirm-album-1280.png), [390 wide](../screenshots/41-02/confirm-album-390.png)
- Save that deselects an Edition and removes a Release: [1280 wide](../screenshots/41-02/confirm-save-1280.png), [390 wide](../screenshots/41-02/confirm-save-390.png)
- Discarding edits: [1280 wide](../screenshots/41-02/confirm-discard-1280.png), [390 wide](../screenshots/41-02/confirm-discard-390.png)
- A long list, in the component gallery: [1280 wide](../screenshots/41-02/confirm-many-rows-1280.png), [390 wide](../screenshots/41-02/confirm-many-rows-390.png)

### Settled here

What the design left open follows the closest existing pattern:

- **Pending and errors:** the dialog closes on the answer. The control that
  asked shows the Spinner, and a failure shows where it did before.
- **Focus:** it goes back to the control that asked. A confirmed discard closes
  the Library dialog too, which gives the focus back to what opened it.
- **A press outside** answers nothing, and Escape answers Cancel.
- **One Copy:** "Remove 1 Copy".
- **Release rows** have the date the Library dialog shows, so "Apr 1985" where
  Releases of an Edition share a year, then the country's name and the Format.
  A Release with several Copies ends with "· 2 Copies", and one without any of
  these details shows its title. The Edition's name comes first when an Edition
  is deselected too, or when the Releases are of several Editions.
- **Discard rows:** "Expanded edition: Vinyl/LP added, CD removed" for changed
  Formats, "Standard edition · 2016 · Europe · Digital Media: added" for a
  chosen Release, and "Deluxe edition: removed from Wishlist" for a wish to
  remove. Choices that are back as they were are no longer asked about.
- **Wishes:** until [03](./03-wish-for-an-album.md) and
  [04](./04-wish-for-editions-and-releases-from-their-hearts.md) replace them,
  the Wishlist's confirmations use the same dialog: "Remove from Wishlist",
  "Standard edition · 1 wish" and "Remove 2 wishes".
- **A cover that failed to load** shows its small Retry, as everywhere.

### Tests

Seen failing, the first group with the old page put back after the build:

- `confirmation-dialog-browser` (both tests) and `moved-release-browser` ("the
  collection dialog moves a wish at once…" and "a link in the dialog leaves
  once…"), against the page as it was: no `alertdialog` appeared.
- `component-gallery-browser`: no "Confirmation dialog" section.
- `collection-confirmations`: 12 of its 14 tests, against functions that
  returned nothing. The other two expect no question.
- `no-browser-dialogs-lint`: lint passed with `alert`.
- `release-album-move`, "removing the last entry keeps the Album, a renamed
  Edition and a moved Release…": only for the missing `copies`. That the data is
  kept was already so.

Removed or replaced, because the browser's dialog is gone:

- `edition-selection-browser`: the assertions that the warning names cached
  artwork and collection metadata. It now expects the "Kept" sentence.
- `moved-release-draft-browser`: three assertions that no question was asked.
  Saving and closing wait for the dialog to close, which a question prevents.
- `browser`, `exact-release-browser`, `moved-release-browser` and
  `outdated-edition-dialog-browser`: the old questions' texts, now the new rows,
  the button, or that no confirmation dialog is open.

**Changed after the review of the epic:** an outdated page deleted Copies that the
question had not listed, or without a question. The request now names the Copies
that the question listed, and is refused when it would remove another one.
[46/01](../../46-catalog-and-artwork-follow-ups/issues/01-refuse-a-save-when-the-saved-selections-changed.md) describes it, with its tests.
