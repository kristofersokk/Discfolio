# 02: Keep the Release actions menu beside long titles

**Type:** design

**What to build:** The work of [10/11](../../10-generated-musicbrainz-schemas-and-release-metadata/issues/11-keep-the-release-actions-menu-beside-long-titles.md). On a Release card whose title wraps at phone widths, such as _THIS MUSIC MAY CONTAIN HOPE._, keep the "⋯" Release actions menu at the top right beside the title instead of on its own line. The cause is `.release-card-heading` in `src/app/globals.css`. Choose the layout with the user. Resolve 10/11 with this ticket.

**Blocked by:** None

**Status:** ready-for-agent

- [ ] Screenshots at 1280 and 390 wide are attached to the Answer.
- [ ] A browser test checks the menu's top is level with the title's first line at 390 wide.
- [ ] 10/11 is resolved.
