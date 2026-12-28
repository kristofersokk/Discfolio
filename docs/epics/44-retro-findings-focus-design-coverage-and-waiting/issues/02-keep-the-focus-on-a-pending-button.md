# 02: Keep the focus on a pending button

**Type:** implementation

**What to build:** A `Button` (`src/components/atoms/button.tsx`) that becomes `pending` keeps the keyboard focus, during the request and after it, for every caller. This is also the fix for [39/09](../../39-catalog-follow-ups/issues/09-keep-the-focus-when-a-dialog-save-fails.md) and [40/18](../../40-interface-and-image-follow-ups/issues/18-keep-the-focus-on-the-search-page-buttons.md). See the [spec](../spec.md).

**Blocked by:** None

**Status:** ready-for-agent

- [ ] A focused button still has the focus while it is pending and after the request succeeds or fails, unless the user moved on or the button is gone.
- [ ] A pending button ignores a click, Enter and Space, and does not submit its form, also when Enter is pressed in a field of that form.
- [ ] It is announced as unavailable and looks as it does today, including styles that rely on `:disabled`.
- [ ] A button that is `disabled` without being pending behaves as before.
- [ ] Local workarounds that this makes unnecessary, such as part of `useFocusAfterPending` in `src/components/molecules/collection-action.tsx`, are removed. Handling for buttons that disappear stays.
- [ ] After a failed save in the collection dialog the focus is on its Save button, unless the collector moved it.
- [ ] After "Search", "Load more artists" and "Load more albums" on the Search page, also when they fail, the focus is on the button. When "Load more" is gone after the last page, the focus is at a sensible place in its results instead. Neither happens to someone who moved on.
- [ ] Both are checked in a browser with the keyboard.
