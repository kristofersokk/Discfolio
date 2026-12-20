# 02: Skeletons for the Library, Wishlist, navigation counts, album hero and artwork

**Type:** implementation

**What to build:** The Library and Wishlist show skeleton cards while loading, the navigation counts show a skeleton pill, the album page shows a skeleton hero while the Album loads, and artwork shows a skeleton box of its final size before fading in, replacing the "Loading artwork" and "Loading exact cover" text.

**Blocked by:** 01: Skeleton and Spinner components, and pending buttons.

**Status:** ready-for-agent

- [ ] Each loading region sets `aria-busy` and keeps a visually hidden status message announcing loading and completion; no visible text-only loading message remains.
- [ ] A failed load replaces skeletons with the existing error and retry message.
- [ ] Browser tests hold or delay the response and check what is shown and announced while waiting and afterwards, not CSS classes.
- [ ] Demo-mode screenshots at desktop and mobile widths recorded in the Answer.
