# 03: Keep the focus when Retry removes its button

**Type:** implementation

**What to build:** The fix for [20/05](../../20-search-and-refresh-controls/issues/05-discography-retry-loses-focus.md) and [32/04](../../32-image-caching-follow-ups/issues/04-keep-focus-when-retry-removes-its-button.md). A Retry that removes its own button moves the focus to the area that replaces it. See the [spec](../spec.md).

**Blocked by:** None

**Status:** ready-for-agent

- [ ] On the Artist page, Retry, "Retry eligibility" and "Retry saved albums" in `src/app/artists/[id]/discography.tsx` move the focus to the status line.
- [ ] A failed Artist image and a failed Release cover move it to the image's own frame, which has an accessible name and keeps the focus while the image loads and once it is shown, is missing or fails again.
- [ ] Every other Retry in the app is checked, and one with the same flaw is fixed too. The Answer lists them.
- [ ] The focus moves only when the pressed button had it, and the page does not scroll.
- [ ] Browser tests press each Retry with the keyboard and check the focus.
