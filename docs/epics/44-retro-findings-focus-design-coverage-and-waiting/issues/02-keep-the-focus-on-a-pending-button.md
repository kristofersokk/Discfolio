# 02: Keep the focus on a pending button

**Type:** implementation

**What to build:** A `Button` (`src/components/atoms/button.tsx`) that becomes `pending` keeps the keyboard focus, during the request and after it, for every caller. See the [spec](../spec.md).

**Blocked by:** None

**Status:** ready-for-agent

- [ ] A focused button still has the focus while it is pending and after the request succeeds or fails, unless the user moved on or the button is gone.
- [ ] A pending button ignores a click, Enter and Space, and does not submit its form, also when Enter is pressed in a field of that form.
- [ ] It is announced as unavailable and looks as it does today, including styles that rely on `:disabled`.
- [ ] A button that is `disabled` without being pending behaves as before.
- [ ] Local workarounds that this makes unnecessary, such as part of `useFocusAfterPending` in `src/components/molecules/collection-action.tsx`, are removed. Handling for buttons that disappear stays.
- [ ] The Answer says which acceptance criteria of [39/09](../../39-catalog-follow-ups/issues/09-keep-the-focus-when-a-dialog-save-fails.md) and [40/18](../../40-interface-and-image-follow-ups/issues/18-keep-the-focus-on-the-search-page-buttons.md) now hold, checked in a browser, and what is left of them.
