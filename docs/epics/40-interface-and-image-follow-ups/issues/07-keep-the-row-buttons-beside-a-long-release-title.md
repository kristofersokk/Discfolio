# 07: Keep the row buttons beside a long Release title

**Type:** implementation

**What to build:** The fix for [23/08](../../23-ui-follow-ups/issues/08-keep-the-row-buttons-beside-a-long-release-title.md). On wide screens a Release row's Library and Wishlist buttons and ⋯ menu stay at the top right, and a long title wraps beside them, as 23/02 did for the menu on phones. See the [spec](../spec.md).

**Blocked by:** None

**Status:** ready-for-agent

- [ ] With a title too long for one line, the buttons and the menu are level with the title's first line at every width where the row has buttons.
- [ ] Rows with a short title look as they do now.
- [ ] With enlarged text that leaves no room for the title, the buttons may go below it; nothing overlaps or is cut.
- [ ] A browser test measures the positions, as the one for phones does.
