# 12: Remove the unused button CSS

**Type:** implementation

**What to build:** After 06 and 07 no element uses the global `.button`, `.secondary-button`, `.release-artwork-error .button` or `.button-pending-content` classes. Delete those rules from `src/app/globals.css`, and drop the album-page exclusions from `tests/no-raw-buttons.test.ts` (Album page folder, `catalog-source-menu.tsx`, `release-artwork.tsx`). Then check whether the Button `inherit` size is still used and remove it if not.

**Blocked by:** 06, 07

**Status:** needs-triage

- [ ] No `.button` or `.secondary-button` rule remains in the global CSS.
- [ ] `tests/no-raw-buttons.test.ts` covers all of `src`.
