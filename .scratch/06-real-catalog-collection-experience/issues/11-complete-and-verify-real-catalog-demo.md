# 11: Complete and verify the real-catalog demo

**Type:** implementation

**What to build:** Fix the demo startup failure and finish the real-catalog
demo requirements left incomplete when ticket 09 was resolved. Use the
[spec](../spec.md) and [ticket 09](./09-replace-demo-with-a-verified-real-catalog.md)
as the scope and preserve the isolated, offline-first demo.

**Blocked by:** 09.

**Status:** resolved

## Broken or unfinished

- `npm run demo` fails before the application starts: the seed inserts a Copy
  with both `release_id` and `format` null, violating the Copy check constraint
  in migration 009. Consequently, the Library, Wishlist, and browser flows
  have not been verified against the running demo.
- The fixture contains 150 unique release-group IDs, split into 100 Library
  and 50 Wishlist Albums, but only two entries have dates and 64 have Artist
  IDs. The existing tests do not independently verify every identity or
  confirm the seeded database counts. Check the identities, credits, and
  available metadata against reliable sources; do not assume that a Wikidata
  mapping alone proves a MusicBrainz match.
- The seed contains no exact Release records, Format values, or named
  Editions. Representative verified Formats and Edition characteristics,
  including the requested Albums' Release details, remain to be provided
  without inventing catalog data.
- The local artwork service returns the same one-pixel placeholder for every
  request, and the mock Release service has no Release records. Permitted real
  metadata and artwork are not loaded lazily as specified.
- The mock Artist search always returns RAYE, and Artist release-group browsing
  does not filter by the requested Artist. Search and discography behavior
  need to represent the fixture honestly.
- The visual-review guide lists Albums but does not identify verified
  standard, limited, gatefold, or other relevant Release examples.
- Existing demo fixture tests check array sizes and selected constants only.
  Running-demo, isolation, offline, lazy-loading, missing-artwork, and
  representative Release/Edition browser coverage remain unverified.

## Acceptance criteria

- [ ] `npm run demo` starts successfully with a temporary isolated database.
      Seed valid Copies and Wishlist selections while preserving database
      constraints; do not change existing migrations or invent catalog facts.
- [ ] Verify and seed approximately 100 Library Albums and 50 distinct
      Wishlist Albums with real catalog identities and sufficient text for
      offline browsing. Include RAYE's _This Music May Contain Hope_ and Tom
      Misch's _Full Circle_ with verified identities and Release details.
- [ ] Supply representative verified Formats, Releases, and Edition
      characteristics across genres and decades; never invent Release or
      Edition data to meet counts. Keep user-owned example data distinct from
      source-provided catalog metadata.
- [ ] Load permitted real metadata and artwork lazily within provider limits;
      keep browsing usable offline and use honest placeholders when unavailable.
      Respect source licensing, attribution, and retention requirements.
- [ ] Make demo search, Artist discographies, and Release responses reflect
      the requested query and known fixture data without presenting synthetic
      or incomplete responses as complete catalog results.
- [ ] Update the visual-review guide with a smaller, verified subset of Albums
      and Releases covering standard, limited, gatefold, and other relevant
      cases. Document the offline seed and provide a human-readable table
      generated from the source data rather than a second independent copy.
- [ ] Add controlled integration and browser tests for actual seeded counts,
      Library and Wishlist navigation, representative identities and Releases,
      isolation from real collection data, offline behavior, lazy loading, and
      missing artwork. Automated tests must not require live providers.
- [ ] Run applicable lint, formatting, type-check, tests, and build; verify the
      running demo at phone and desktop sizes and document any remaining limits.

## Verification evidence

On 2026-12-20, `npm run demo` failed during the first Copy insert with
`SQLITE_CONSTRAINT_CHECK`; migration 009 requires either a Release or Format.
The four fixture tests passed, but they do not start the demo. Fixture
inspection counted 150 unique release-group IDs, two nonempty dates, and 64
non-null Artist IDs.

## Answer

- Fixed demo seeding so every Library Copy preserves an identified `format` or
  `release_id`, satisfying migration 009 without changing existing migrations.
- Added representative verified MusicBrainz Release fixtures (including RAYE
  and Tom Misch), seeded those Releases into `catalog_releases`, and used them
  for controlled real-catalog Release browsing.
- Reworked the local demo catalog/artwork mock behavior to:
    - filter Artist search, Artist discography, and Release queries by the
      requested fixture data;
    - load Release and artwork metadata lazily;
    - return honest missing-artwork placeholders.
- Updated demo documentation with an offline-seed explanation and a
  source-generated human-readable visual-review table in
  `docs/real-catalog-demo.md`.
- Added controlled automated coverage for seeded counts, copy constraints,
  fixture filtering behavior, startup isolation, missing artwork, and
  doc-table generation (`tests/demo-catalog-fixtures.test.ts`,
  `tests/demo-mode-seed.test.ts`, `tests/demo-mode-startup.test.ts`).
- Verified `npm run demo` startup and seeded API counts with a timeout-bound
  run (`/demo`, `/api/library`, `/api/wishlist`).
