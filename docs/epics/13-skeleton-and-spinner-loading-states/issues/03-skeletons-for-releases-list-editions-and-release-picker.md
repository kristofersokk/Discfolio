# 03: Skeletons for the Releases list, Editions area and Release picker

**Type:** implementation

**What to build:** The Releases list shows skeleton Edition groups and rows in the layout from epic 12 while loading; the Editions and membership area and the collection buttons on the album page show skeletons while membership loads, so no unready button can be clicked; and the collection dialog's Release picker shows skeleton rows and keeps its size.

**Blocked by:** 01: Skeleton and Spinner components, and pending buttons.

**Status:** ready-for-agent

- [ ] Each loading region sets `aria-busy` and keeps a visually hidden status message announcing loading and completion; no visible text-only loading message remains.
- [ ] A failed load replaces skeletons with the existing error and retry message.
- [ ] Browser tests hold or delay the response and check what is shown and announced while waiting and afterwards, not CSS classes.
- [ ] Demo-mode screenshots at desktop and mobile widths recorded in the Answer.
