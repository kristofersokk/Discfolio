# 11: Keep the Release actions menu beside long titles on phones

**Type:** follow-up

Found while taking 04's demo screenshots at 390px. On a Release card whose
title wraps, such as _THIS MUSIC MAY CONTAIN HOPE._, the "⋯" Release actions
menu wraps onto its own line below the title instead of staying at the top
right. This happens with every 04 design candidate and before 04, so it comes
from `.release-card-heading` in `src/app/globals.css`.

**Blocked by:** None.

**Status:** needs-triage

- [ ] Keep the menu beside the title at phone widths, chosen with the user as
      a visual design change, or fold this into spec 12.

## Comments

- 2026-12-25: Decided in the follow-up triage; replaced by [23/02](../../23-ui-follow-ups/issues/02-keep-the-release-actions-menu-beside-long-titles.md), which resolves this issue.
