# 02: Keep the focus on a pending button

**Type:** implementation

**What to build:** A `Button` (`src/components/atoms/button.tsx`) that becomes `pending` keeps the keyboard focus, during the request and after it, for every caller. This is also the fix for [39/09](../../39-catalog-follow-ups/issues/09-keep-the-focus-when-a-dialog-save-fails.md) and [40/18](../../40-interface-and-image-follow-ups/issues/18-keep-the-focus-on-the-search-page-buttons.md). See the [spec](../spec.md).

**Blocked by:** None

**Status:** resolved

- [x] A focused button still has the focus while it is pending and after the request succeeds or fails, unless the user moved on or the button is gone.
- [x] A pending button ignores a click, Enter and Space, and does not submit its form, also when Enter is pressed in a field of that form.
- [x] It is announced as unavailable and looks as it does today, including styles that rely on `:disabled`.
- [x] A button that is `disabled` without being pending behaves as before.
- [x] Local workarounds that this makes unnecessary, such as part of `useFocusAfterPending` in `src/components/molecules/collection-action.tsx`, are removed. Handling for buttons that disappear stays.
- [x] After a failed save in the collection dialog the focus is on its Save button, unless the collector moved it.
- [x] After "Search", "Load more artists" and "Load more albums" on the Search page, also when they fail, the focus is on the button. When "Load more" is gone after the last page, the focus is at a sensible place in its results instead. Neither happens to someone who moved on.
- [x] Both are checked in a browser with the keyboard.

## Answer

A pending `Button` has `aria-disabled` instead of `disabled`, so the browser leaves it the focus, and its click handler ignores presses, which also stops its form from submitting. It keeps `data-disabled`, which its styles use.

- **Not Base UI's `focusableWhenDisabled`,** which the spec names: that also cancels every key but Tab, so Page Down would do nothing while a focused button is pending. `Button` handles the prop itself, for a button that is disabled for a while without being pending. Two places use it: Save in the collection dialog after a save that could not be confirmed, and "Load more" while a saved page that turned out stale refreshes.
- **"Load more"** is now `src/app/search/load-more-button.tsx`. When it goes away with the focus, the focus goes to the first new result, or to the last result when nothing is new. After a failure it goes to the "Retry artist search" or "Retry album search" button, because that replaces "Load more", as before. The page scrolls to it only for someone using the keyboard.
- **Workarounds:** `useFocusAfterPending` became the smaller `useFocusIfDisabled`, for a removal whose error switches the button off. The "Move here" strip only handles its button being gone.
- `.format-dialog [aria-disabled='true']` in `globals.css` leaves out a `Button`, which would otherwise fade while pending.

The look is unchanged: pictures of the pending buttons in the collection and rename dialogs and of the Search form (both at 1280 and 390 px), and of the gallery's Pending and Disabled buttons, are identical to the byte before and after. A button used with the keyboard now also shows its focus ring while pending.

- Pending Save: [1280 wide](../screenshots/44-02/save-1280.png), [390 wide](../screenshots/44-02/save-390.png)
- Pending Search: [1280 wide](../screenshots/44-02/search-1280.png), [390 wide](../screenshots/44-02/search-390.png)

The keyboard checks ran in headless Chromium, as browser tests; other browsers and a screen reader were not tried.

Tests seen failing first:

- `pending-button-focus-browser.app.test.ts` (new, 3 tests): the pending button did not have the focus or `aria-disabled`.
- `release-row-actions-browser.app.test.ts` (3 tests): timed out waiting for the focus on the pending button.
- `edition-selection-browser.app.test.ts`: Save did not have the focus after an unconfirmed save.
- `button.test.ts`: the pending button had the `disabled` attribute. Its new test of `focusableWhenDisabled` passed from the start, as Base UI supports the prop too.

Tests changed, none only removed:

- `release-row-actions-browser.app.test.ts` waited in two places until the focus was on the page's body; it now expects it on the pending button. Its wait for `disabled` to end, which a pending button no longer has, waits for the Spinner to go.
- `button.test.ts` expected `disabled` on a pending button; it now expects `aria-disabled` and no `disabled`.

The epic's review found that "Load more" could pass the focus to the wrong result. When it went away after a background refresh, without a press, it used the count of an earlier press or 0. It now also takes the count when it gets the focus. The new test in `pending-button-focus-browser.app.test.ts`, '"Load more" that goes away after a refresh passes the focus on from where it was', failed first: it timed out waiting for the focus on the last result.
