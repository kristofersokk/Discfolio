# 12: Triage validation baseline failures

**Type:** follow-up

**What to investigate:** During ticket 11 validation, baseline repository checks
outside the modified demo scope failed. Capture and triage these failures so
future ticket validation can rely on clean defaults.

**Blocked by:** None.

**Status:** wontfix

## Findings to triage

- `npm test` fails in multiple suites with
  `ERR_MODULE_NOT_FOUND: Cannot find package '@/library' ...` while running the
  Node test runner command from `package.json`.
- `npm run lint` fails due existing warnings in unchanged files:
  `src/app/artist-image.tsx` and `src/catalog/artist-image.ts`.
- `npm run format:check` fails due existing formatting differences in unchanged
  files:
  `docs/epics/06-real-catalog-collection-experience/issues/01-show-metadata-provenance-and-conflicts.md`,
  `docs/epics/06-real-catalog-collection-experience/issues/02-show-verified-artist-identities-and-images.md`,
  `docs/epics/06-real-catalog-collection-experience/issues/04-preserve-artwork-and-edition-controls-during-navigation.md`,
  `src/app/artist-portrait.tsx`,
  `src/catalog/artist-image.ts`,
  `tests/artist-image-view.test.ts`,
  `tests/artist-image.test.ts`.

## Answer

Won't fix: obsolete. These failures predate epic 14; every epic since has resolved only with a clean `npm run check`.
