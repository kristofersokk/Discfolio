# 01: Remove Discogs Releases and cross-source reconciliation from the product

**Type:** implementation

**What to build:** The album page lists only MusicBrainz Releases. There is no Discogs section, Discogs search, "load more", Discogs attribution or Discogs links anywhere, the catalog-source menu offers only its MusicBrainz link and metadata table, and Release cards no longer show ambiguous-match or reconciliation flags. The Discogs catalog client, the Discogs-only API routes (Discogs Releases, Discogs selections, Release Discogs links), the Discogs policy module, the attribution component and the cross-source reconciliation module are deleted.

**Blocked by:** None (can start immediately). Epic 07 must be resolved first.

**Status:** resolved

- [x] Delete the Discogs client, routes, policy, attribution and reconciliation code, and every UI path that reaches them, including the MusicBrainz lookup of Discogs links.
- [x] Remove the Discogs part of the catalog-source menu and reconciliation flags from Release cards.
- [x] Delete the tests that only cover Discogs (client, routes, links, collection saving, reconciliation) and remove Discogs cases from the remaining tests.
- [x] Release discovery, album page data, saving to the Library and Wishlist, and metadata refresh behave as before for MusicBrainz Releases, shown by the existing route tests with the fake MusicBrainz server.
- [x] The Release-discovery and exact-Release browser tests pass with the Discogs section gone.
- [x] Stored data and provenance are left for ticket 02; the app must still start against existing data.

## Answer

- Deleted `src/catalog/discogs.ts`, `src/library/discogs-policy.ts`,
  `src/library/reconciliation.ts`, `src/app/discogs-attribution.tsx`, the
  Discogs Releases, Discogs selections and Release Discogs links routes, and
  `getDiscogsReleaseLinksFromMusicBrainz` in `src/catalog/musicbrainz.ts`.
  Release discovery and metadata refresh no longer run reconciliation after a
  complete pass. The Discogs schemas in `src/library/schemas.ts` are gone.
- The album page Releases section has no Discogs section, search, "load
  more", saved-Discogs cards or link checks. Release cards drop the Discogs
  menu link, the Discogs value attribution and the "Ambiguous match: confirm
  or correct the edition." line. The `uncertain` flag itself stays, because
  Edition classification still uses it. The Album menu drops "View Album in
  Discogs". Album headers in the album page, Library, search and Artist
  discography drop the per-field attribution. The metadata table drops the
  attribution next to values. The layout footer held only the Discogs API
  notice, so it is removed. No layout needed new styling.
- Deleted the Discogs-only tests (client, routes, links, collection saving,
  reconciliation) and the reconciliation case in
  `tests/release-discovery.test.ts`. The Release-discovery browser test now
  uses MusicBrainz provenance, checks the MusicBrainz menu link and metadata
  origin, and asserts that the page sends no Discogs requests and shows no
  Discogs or "Ambiguous match" text. The exact-Release browser test still
  seeds stored Discogs values, to show that existing data loads with no
  Discogs links or attribution.
- Left for 02: `discogs` is still a metadata source and source-ID key, so
  metadata tables still list stored Discogs values with the "Discogs" origin.
  Rows created by the old Discogs save route keep their stored placeholder
  title "Discogs Release" until 02 removes Discogs-only Releases.
- Checks: `npm run format:check`, `npm run lint`, `npm run typecheck`,
  `npm test` (110 of 110), `npm run build` and `npm run test:standalone`
  pass.
- Later decision (user, during 02): the "Ambiguous match: confirm or correct
  the edition." line is restored on Release cards. It comes from Edition
  classification (the `uncertain` flag of non-Official MusicBrainz Releases),
  not from cross-source matching, so story 7 does not cover it. The
  Release-discovery browser test now expects the line on an uncertain
  Release and still asserts that no Discogs text shows.
