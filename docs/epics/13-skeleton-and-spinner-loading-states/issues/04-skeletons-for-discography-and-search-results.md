# 04: Skeletons for the discography and search results

**Type:** implementation

**What to build:** An Artist's discography shows skeleton cards while loading, with the "Loaded X of Y" progress still announced, and saved-status badges show a small skeleton while checking so cards keep their size. Search results show skeleton rows while searching, and refresh and load-more show skeleton rows below the existing results.

**Blocked by:** 01: Skeleton and Spinner components, and pending buttons.

**Status:** ready-for-agent

- [ ] Each loading region sets `aria-busy` and keeps a visually hidden status message announcing loading and completion; no visible text-only loading message remains.
- [ ] A failed load replaces skeletons with the existing error and retry message.
- [ ] Browser tests hold or delay the response and check what is shown and announced while waiting and afterwards, not CSS classes.
- [ ] Demo-mode screenshots at desktop and mobile widths recorded in the Answer.
