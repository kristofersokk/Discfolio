# 18: Keep the focus on the Search page buttons

**Type:** follow-up

Found by reading the code while fixing the review findings of this epic; not tried in a browser. "Search", "Load more artists" and "Load more albums" (`src/app/search/search.tsx`) are disabled while they load, and the browser drops the focus of a disabled button. A keyboard user then starts again from the page. The Library and Wishlist actions had the same flaw; `useFocusAfterPending` in `src/components/molecules/collection-action.tsx` gives them the focus back. Saving in a dialog is [39/09](../../39-catalog-follow-ups/issues/09-keep-the-focus-when-a-dialog-save-fails.md).

**Blocked by:** None

**Status:** needs-triage

- [ ] After "Search" and after "Load more", also when they fail, the focus is on the button, or at a sensible place when the button is gone, unless the user has moved on.
