# 04: Decide on the duplicate phone Release actions

**Type:** design

**What to build:** The work of [18/13](../../18-shared-components-and-buttons/issues/13-decide-on-the-duplicate-phone-release-actions.md). On phones a Release row offers each collection action twice: its icon-only Library and Wishlist buttons and the ⋯ menu's Add and Remove items. Show the user a design sheet (Today | keep the menu items | drop them) in a design round, record the choice in the Answer, and build it.

**Blocked by:** None

**Status:** resolved

- [x] The user's choice is recorded in the Answer, with screenshots at 390 wide.
- [ ] If the menu items go, a browser test checks that the phone menu has no collection items and the row buttons still work.

## Answer

The user chose to drop the buttons and keep the menu items (candidate B, 2026-12-27). On phones a Release row has no Library and Wishlist buttons; its ⋯ menu has the Add and Remove items, with "Already in your Library" on a wish that is not possible. Wider screens are unchanged. So a phone row no longer shows whether the Release is in the Library or on the Wishlist; the menu's items say it.

What the buttons did for an action that is running moved to the menu button:

- While an action chosen from the menu is saved, the ⋯ becomes the Spinner, in the tertiary colour. The button is `aria-busy` but stays enabled, so it keeps the focus.
- After the action, a failure, or a closed collection dialog, the focus is on the ⋯ button.
- A failure shows in the row, below the chips, as before.

The third criterion does not apply, as the menu items stay. Instead, a browser test checks that a phone row has no such buttons and that the menu's actions work.

Seen failing first, in `tests/release-row-actions-browser.app.test.ts`: `no row has Library or Wishlist buttons` (18 instead of 0), then a timeout waiting for the Spinner on the ⋯ button, which its stylesheet kept hidden without `data-pending`.

Screenshots from the demo (the gold outline around the pending and failed rows is the app's focus style):

- Row: [1280](../screenshots/23-04/23-04-row-1280.png), [390](../screenshots/23-04/23-04-row-390.png), [320](../screenshots/23-04/23-04-row-320.png)
- Menu open: [390](../screenshots/23-04/23-04-menu-390.png), [320](../screenshots/23-04/23-04-menu-320.png)
- Action running: [390](../screenshots/23-04/23-04-pending-390.png); failed: [390](../screenshots/23-04/23-04-error-390.png)
