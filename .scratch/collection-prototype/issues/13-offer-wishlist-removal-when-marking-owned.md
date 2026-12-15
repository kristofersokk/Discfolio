# 13: Offer wishlist removal when marking an edition owned

**What to build:** Offer to remove a wishlisted edition when the collector marks it as owned.

**Blocked by:** 02: Save standard editions to Library; 03: Manage Wishlist entries; 04: Manage named editions.

**Status:** resolved

- [x] When marking a wishlisted standard or named edition as owned, show an option to remove that edition from the Wishlist.
- [x] Keep the wish unchanged unless the collector explicitly chooses removal; do not offer removal for an edition that is not wishlisted.
- [x] Remove the selected wish only after ownership is saved successfully. Do not change wishes for other editions, and surface any failure to save ownership or remove the wish.
- [x] Add focused browser coverage for choosing and declining removal, a non-wishlisted edition, and save failure.

## Answer

Standard and named editions offer an unchecked removal option. Ownership saves
first; failures preserve or reconcile Wishlist state and report partial or
unconfirmed outcomes. Other editions remain unchanged.

- `npm test`: 36 tests passed; the suite uses isolated browser and database
  directories. Final focused browser cases also passed after the review fix.
- `npm run lint`, `npm run format:check`, and `npm run typecheck` passed.
- Browser checks covered keyboard focus and operation, phone/tablet/desktop
  widths, and 200% zoom. Foreground/background contrast is 15.29:1 and focus
  accent/background contrast is 10.71:1. Screen-reader follow-up: ticket 20.
- Medium-depth independent standards and spec review: no standards findings;
  one spec finding about lost removal responses was fixed and regression-tested.
- Production build and standalone deployment test passed in isolated output.
