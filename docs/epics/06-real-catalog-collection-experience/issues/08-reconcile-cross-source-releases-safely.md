# 08: Reconcile cross-source Releases safely

**Type:** implementation

**What to build:** Reconcile sufficiently supported cross-source Releases while preserving every saved Copy, Wishlist selection, date, correction, and source identity and refusing arbitrary or conflicting merges.

**Blocked by:** 06: Discover Discogs Releases safely; 07: Save Discogs-only Releases to a collection.

**Status:** resolved

- [ ] Prefer a unique explicit catalog link over heuristic matching.
- [ ] Without an explicit link, require the same Album, matching label and catalog number, and corroboration from at least one optional physical or release field.
- [ ] Accept missing optional fields, reject populated conflicts, allow harmless normalization and compatible partial dates, and require a unique eligible candidate on both sides.
- [ ] Leave multiple eligible or conflicting candidates separate and flag them instead of selecting arbitrarily.
- [ ] Preserve saved data atomically for unique matches, including all Copies, distinct Wishlist selections, dates, corrections, source values, and identities.
- [ ] Preserve and flag incompatible Edition assignments rather than silently replacing or choosing one.
- [ ] If accepted evidence later becomes conflicting or ambiguous, flag it and stop presenting the association as confirmed.
- [ ] Add controlled integration coverage for explicit links, heuristics, missing/conflicting/partial/multiple evidence, ambiguity, saved data, Edition conflicts, and atomic failure.

## Answer

- Added explicit-link-first and heuristic cross-source reconciliation with
  unique-candidate ambiguity and conflict handling.
- Preserved source identities, metadata, corrections, Copies, and Wishlist
  selections in a transaction; incompatible Edition assignments remain flagged.
- Integrated implementation commits `bddb6f5` and `3ea7731`; reconciliation
  tests pass (6 tests).
