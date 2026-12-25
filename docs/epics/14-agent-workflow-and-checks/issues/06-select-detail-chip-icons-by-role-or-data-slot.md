# 06: Select detail chip icons by role, name or data-slot

**Type:** implementation

**What to build:** `tests/release-discovery-browser.test.ts` (~656, ~690) counts `svg` elements inside detail chips. Switch to a role, an accessible name or a `data-slot` hook, as the conventions' selector rule says.

**Blocked by:** None

**Status:** resolved

- [x] No browser test selects chip icons by the `svg` tag.

## Comments

- 2026-12-25: Decided in the follow-up triage; replaced by [16/11](../../16-retro-findings-checks-and-design-rounds/issues/11-select-chip-icons-without-the-svg-tag.md), which resolves this issue.

## Answer

- Done in [16/11](../../16-retro-findings-checks-and-design-rounds/issues/11-select-chip-icons-without-the-svg-tag.md#answer): the chip icons carry `data-slot='release-detail-icon'`, and the test counts those.
