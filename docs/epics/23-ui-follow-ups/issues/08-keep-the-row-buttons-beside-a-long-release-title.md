# 08: Keep the row buttons beside a long Release title

**Type:** design

**What to build:** On wide screens, such as at 1280 wide, a very long Release title takes the whole line of a Release row, and the Library and Wishlist buttons and the "..." menu drop to the next line. In other rows they stand at the right of the title. Keep them at the top right, level with the title's first line, and let the title wrap beside them. On phones, [23/02](./02-keep-the-release-actions-menu-beside-long-titles.md) did this for the menu; wider screens kept the wrapping of `.release-row-heading` in `src/app/globals.css`. Seen while building 23/02 to 23/04.

**Blocked by:** None

**Status:** needs-triage

- [ ] With a title too long for one line, the buttons and the menu are level with the title's first line at every width where the row has buttons.
- [ ] Rows with a short title look as they do now.
- [ ] A browser test measures the positions, as the one for phones does.
