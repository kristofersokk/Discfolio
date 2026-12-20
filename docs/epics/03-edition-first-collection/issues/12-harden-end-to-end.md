# 12: Harden and verify end-to-end behavior

**Type:** implementation

**Status:** resolved

**What to build:** Complete focused integration and browser verification for
the Edition-first collection workflows. The final ticket proves persistence,
catalog resilience, scoped collection actions, accessibility, migration/reset
behavior, and normal application deployment checks.

**Blocked by:** 05: Discover Releases on Album visits, 06: Make Release cache freshness predictable, 07: Present Editions and Releases Edition-first, 08: Add scoped Album and Edition actions, 09: Keep sidebar counts stable, 10: Add artwork and page transitions

- [x] Browser workflows cover Edition, exact-Release, Format, confirmation,
      tabs, cache, offline, counts, accessibility, and scoped editing behavior.
- [x] Database integration tests cover Copy multiplicity, independent wishes,
      Unclassified and unknown-Format Releases, refresh omissions, corrections,
      partial discovery, cache freshness, and failures.
- [x] Release date sorting covers complete, partial, missing, tied, and
      unparseable dates.
- [x] Multi-Format and Unknown tabs do not duplicate or misclassify selections.
- [x] Unrelated edits protect hidden multiple Copies.
- [x] Isolated reset and append-only migration checks prove normal startup and
      refresh are not destructive.
- [x] Tests use temporary storage and controlled catalog responses, never a
      developer database or live catalog service.
- [x] Build, lint, format, typecheck, tests, and applicable standalone checks
      pass.

## Comments

Claimed against the requested integration base through Ticket 09. Ticket 10's
implementation is an ancestor of that base, although its tracker status remains
claimed pending review.

The isolated full suite passed 53 tests; the additional browser-server isolation
tests passed separately. The production build and standalone check passed.
Repository-wide formatting remains blocked by the existing issue 13. Ticket 12
remains claimed pending the required issue review and accessibility spot-check.
Ticket 11 was merged from integration commit
`2e7ae7e6a8e3ddf5e0519629f180091d10fbb5d79ba1a193ee141b10e076d6f9`;
the affected browser tests, build, lint, typecheck, and standalone check passed
after the merge.

## Answer

The isolated end-to-end suite now covers collection persistence, catalog
failure and refresh behavior, scoped actions, sorting, accessibility,
migration/reset safety, and standalone deployment. Default parallel `npm test`,
format, lint, typecheck, build, and standalone checks pass.
