# 15: Break long Release dates on phones with large text

**Status:** needs-triage

At 320 px wide with 32 px root text, the Album page can scroll sideways by 2 px. The date in a Release row's metadata line never breaks (`.release-row-content time` has `white-space: nowrap`), and some dates are wider than the room beside the cover: 141 px in 82 px.

Measured with the Album "No Jacket Required" in the browser test of [40/06](./06-fit-the-album-panel-at-any-width.md), where the covers fail to load.

## Answer

Fixed in [16](./16-put-the-row-buttons-under-the-menu-in-narrow-release-rows.md): a date that is wider than its line breaks. The browser test of 40/06 now checks the Album page at 320 px wide with 32 px text too.
