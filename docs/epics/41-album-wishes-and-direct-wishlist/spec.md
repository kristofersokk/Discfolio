# 41: Album wishes and a direct Wishlist

Status: ready-for-agent

## Problem Statement

- An Album cannot be wished for as such: its heart opens a dialog that asks for Editions.
- That dialog repeats what the hearts on the Album, its Editions and its Releases are for, and "On Wishlist" on a Release opens it although nothing about such a wish can be edited.
- The Album's heart is on for any wish in the Album, and pressing it removes all of them.
- Removals and discarded edits are confirmed in the browser's own dialogs. Their text warns that Album data may be deleted, which no code does.

## Solution

An Album can be wished for in any Edition. Each heart shows and changes only its own wish: an Album or Edition heart asks for the Formats in a small popover, and a Release heart switches on and off. The Wishlist half of the collection dialog goes. What still needs confirming is confirmed in Discfolio's own dialog, with true text.

## User Stories

1. As a collector, I want to wish for an Album in any Edition, so that I need not decide on an Edition first.
2. As a collector, I want to wish for an Album whose Editions are not known yet, so that I can add it straight from a search.
3. As a collector, I want to choose Formats when I wish for an Album or Edition, with any Format as the default, so that the common case takes one more press.
4. As a collector, I want to press the heart again to change the Formats or remove the wish, so that everything about it is in one place.
5. As a collector, I want a Release's heart to switch at once, so that no dialog stands in the way.
6. As a collector, I want each heart to change only its own wish, so that I never lose the others by accident.
7. As a collector, I want the Album and its Edition cards to hint at wishes below them, so that I do not miss those.
8. As a collector, I want the Wishlist page to say "Any edition" for an Album wish, so that I can tell it from a wish for the Standard edition.
9. As a collector, I want the Format filter on the Wishlist page to find Album wishes too.
10. As a collector, I want to be offered to remove a wish that my new Copy fulfils, so that my Wishlist stays current without anything vanishing by itself.
11. As a collector, I want to confirm the removal of Copies in a dialog that looks like Discfolio and says what happens.
12. As a collector, I want an Album's details and my Edition corrections kept after its last entry is removed, so that they are there if I add it again.
13. As a keyboard or screen reader user, I want the popover and the confirmation to take and give back the focus, so that I keep my place.
14. As a phone user, I want the same choices as on a wide screen.

## Implementation Decisions

- The [glossary](../../glossary.md) defines the Album wish and which wishes stay when a Copy is added.
- **Schema:** a wish's Edition becomes optional. A wish that names a Release must name an Edition, and an Album has at most one Album wish. Until the first release the baseline migration is changed in place, so local databases are recreated.
- Storing an Album wish as one for the Standard edition was turned down, as it claims something the collector did not say.
- Deriving Editions leaves Album wishes alone: they follow no kind, are not joined with Edition wishes and keep no Edition in use.
- **API:** a wish is saved or removed by naming its one target, an Album, Edition or Release, as the Release rows' change already does for a Release. The answer is the Album's selections, which say whether the Album itself is wished for and in which Formats. The Wishlist half of the request that replaces a whole list, and of the scoped removal, goes.
- A wish for an Edition that no longer exists is refused with 409, and the page shows the current Editions.
- **Popover:** "Any format" is preselected, and the four Formats can be combined. Choosing a Format clears "Any format", and clearing the last one selects it again. The button says Add, or Save beside Remove when the wish exists. Closing the popover discards changes without asking.
- **Hearts:** the Edition's heart is on for its whole-Edition wish only. Release rows keep the reasons for a blocked heart, also those from [39/08](../39-catalog-follow-ups/issues/08-show-and-move-a-copy-whose-release-moved.md).
- **Hints:** the Album counts the wishes for its Editions and Releases, and an Edition card counts those for its Releases.
- "On Wishlist" badges in search and on the Artist page still count a wish at any level.
- "Manage Wishlist" and "Edit Wishlist selections" leave the menus.
- Removing a wish is never confirmed. Removing Copies always is, and so is discarding unsaved edits in the Library dialog.
- **After adding a Copy:** the success toast offers "Remove from Wishlist" when an Album wish or a wish for the Copy's Edition fits its Format. A wish for any Format always fits. The button removes the wishes that fit. The heart remains the lasting way to do it, so the toast is not the only one.
- The Library dialog otherwise stays, with its option to remove an Edition's wish.
- Confirmations use one shared dialog. A lint rule refuses the browser's alert, confirm and prompt, and the UI conventions say so.

## Testing Decisions

- Tests check what the collector sees or what is stored, not the components inside.
- No new seams. Storing, the rules between wishes and Copies, and derivation are tested through the collection functions with a test database, as in `tests/wishlist.test.ts`, `tests/release-row-changes.test.ts` and `tests/derived-editions.test.ts`.
- Hearts, popover, hints, toast and confirmation are tested in browser tests that hold the app's API answers, as in `tests/release-row-actions-browser.app.test.ts` and `tests/edition-selection-browser.app.test.ts`. Tests of the removed Wishlist dialog are removed or moved to the hearts.

## Out of Scope

- Redesigning the Library dialog. It may follow the popover once that has proved itself.
- Copies that name no Edition.
- Removing wishes automatically, other than the exact Release's wish as today.

## Further Notes

Decided with the user in the grilling session of 2026-12-27. The epic waits for [39](../39-catalog-follow-ups/spec.md) and [40](../40-interface-and-image-follow-ups/spec.md), which change the same dialog, Release rows and styles.
