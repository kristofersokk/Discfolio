# 02: Keep the Release actions menu beside long titles

**Type:** design

**What to build:** The work of [10/11](../../10-generated-musicbrainz-schemas-and-release-metadata/issues/11-keep-the-release-actions-menu-beside-long-titles.md). On a Release card whose title wraps at phone widths, such as _THIS MUSIC MAY CONTAIN HOPE._, keep the "⋯" Release actions menu at the top right beside the title instead of on its own line. The cause is `.release-card-heading` in `src/app/globals.css`. Choose the layout with the user.

**Blocked by:** None

**Status:** ready-for-agent

- [ ] Screenshots at 1280 and 390 wide are attached to the Answer.
- [ ] A browser test checks the menu's top is level with the title's first line at 390 wide.

## Comments

2026-12-27: Measured in epic 22's review. The phone inset of 22/05 made the title
column of a Release row narrower, because the action buttons stand beside the
title: 73 px instead of 105 at 390 wide, and 113 px instead of 145 at 430. "No
Jacket Required" now takes three lines at 390. The layout chosen here should
give the title more room.
