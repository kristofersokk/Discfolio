# 11: Select chip icons without the svg tag

**Type:** implementation

**What to build:** The fix from [14/06](../../14-agent-workflow-and-checks/issues/06-select-detail-chip-icons-by-role-or-data-slot.md): `tests/release-discovery-browser.test.ts` (~656, ~690) counts `svg` elements inside detail chips. Switch to a role, an accessible name or a `data-slot` hook, as the conventions' selector rule says. Resolve 14/06 with this ticket.

**Blocked by:** None

**Status:** resolved

- [x] No browser test selects chip icons by the `svg` tag.
- [x] 14/06 is resolved.

## Answer

- The detail chip icon in `src/app/albums/[id]/release-detail-chips.tsx` carries `data-slot='release-detail-icon'`, and `tests/release-discovery-browser.test.ts` counts `[data-slot="release-detail-icon"]` instead of `svg`. The test failed on the new selector before the hook was added and passes with it.
- No other browser test selects elements by the `svg` tag (`tests/exact-release-browser.test.ts` already uses `[data-slot="collection-icon"]`).
- Resolves [14/06](../../14-agent-workflow-and-checks/issues/06-select-detail-chip-icons-by-role-or-data-slot.md).
