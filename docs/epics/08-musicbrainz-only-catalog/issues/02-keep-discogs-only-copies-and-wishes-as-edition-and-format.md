# 02: Keep Discogs-only Copies and wishes as Edition and Format, and drop stored Discogs data

**Type:** implementation

**What to build:** A Copy or Wishlist selection that pointed at a Discogs-only Release is kept as a Copy or wish of its Edition and Format with no specific Release. Discogs-only Releases and stored Discogs IDs are gone, Discogs is no longer a provenance origin or a source-ID key, metadata tables show MusicBrainz values and collector corrections only, and Edition suggestions that came only from Discogs format descriptors are removed. The demo collection contains no Discogs-only Releases.

**Blocked by:** 01: Remove Discogs Releases and cross-source reconciliation from the product.

**Status:** resolved

- [x] Edit the existing migrations and seed data (migrations are not append-only yet) so that Copies and selections referencing a Discogs-only Release have the Release cleared and keep Edition and Format, then Discogs-only Releases and Discogs IDs are removed.
- [x] Remove the Discogs key from the provider-keyed source-ID map. Decide whether the map keeps its shape and record the decision and reason in the Answer.
- [x] Drop Discogs as a provenance origin and the precedence rule between catalogs; keep the catalog-versus-correction split (ADR 0002).
- [x] Remove Discogs-only Edition suggestions.
- [x] Remove Discogs-only Releases from the demo fixtures and seed.
- [x] Tests cover a Copy and a wish of a Discogs-only Release surviving as Edition and Format, and metadata provenance with MusicBrainz as the only catalog source.

## Answer

- Data: no existing migration or seed held Discogs data. It lived only in
  rows the app wrote at runtime. An edited migration does not run again on a
  database that already applied it, so the cleanup is a new migration,
  `migrations/017-keep-musicbrainz-catalog-data.ts`, which cleans existing
  databases too. Spec 09 folds it into the squash. A Discogs-only Release is
  a `catalog_releases` row with a Discogs ID and no MusicBrainz ID, which
  includes the old "Discogs Release" placeholders.
    - Edition: the selection's own Edition, else the Release's Edition
      assignment (Standard, or its named Edition), else the Standard edition.
      Missing `editions` rows are created.
    - Format of a Copy: the first owned Format of the Release, else of the
      collector's corrected formats, else of the stored Discogs formats. A Copy
      without a Release must have a Format (schema check and Edition picker), so
      a Copy with no Format evidence is removed. The user accepted that loss
      ([04](./04-triage-discogs-copies-without-format-evidence.md), `wontfix`).
    - Wishes keep their formats (`[]`, any Format). An Edition has at most
      one wish without a Release, so wishes that meet on one Edition merge
      into one: if the Edition already has a wish without a Release, that
      wish is kept; otherwise the first converted wish (lowest ID) is. The
      kept wish takes the union of the merged wishes' formats, and `[]` if
      any of them is `[]` (any Format covers the others). This covers both
      cases: an Edition that already had a wish without a Release, and
      several Discogs wishes on one Edition.
    - Then Discogs-only Releases and their cached artwork are deleted, and the
      `discogs` key, including a JSON `null` value, is removed from
      `source_ids` and from every `metadata_values` field of saved Albums and
      Releases. Reconciliation entries (`metadata_values.reconciliation`,
      shown as a "reconciliation" row in the metadata table) are removed.
      Collector corrections and legacy `unknown` values stay. `down()` cannot
      restore the data.
    - Displayed columns: where a field held a Discogs value, its column
      (Album `title`, `artist`, `year`, `credits`; Release `title`, `status`,
      `date`, `country`, `formats`) is recomputed from the remaining values
      in the app's display order (user, unknown, MusicBrainz, locally
      inferred, as `getDisplayedMetadataEntry`), else set empty (`''` for
      titles and artist, `null`, or `[]`). Columns of fields without a
      Discogs value are left alone, because older rows may hold correct
      values with no metadata entry. A reconciled Release's `uncertain` is
      recomputed from its status (non-Official is uncertain), as a
      MusicBrainz refresh does; reconciliation could only have turned it on.
      `catalog_formats` of the affected Albums and their named Editions is
      recomputed from the remaining Releases, as the app does after a
      refresh. Other columns reconciliation merged (`vinylSizes`,
      `vinylCount`, `lpCount`, `mediaKnown`, `classifications`) are not in
      `metadata_values`, so they cannot be recomputed; the Discogs Releases
      the app saved had only their empty defaults, so nothing came from
      Discogs there. An Edition assignment that reconciliation copied is the
      collector's and stays.
- Source-ID map: the provider-keyed shape `{ musicbrainz: id }` stays.
  `SourceIdentifiers` is now keyed by `CatalogSource` (`'musicbrainz'` only),
  and `sourceIdentifiersSchema` rejects any other key. Reason: the map is a
  stored JSON column on two tables, part of the Album and Release API
  payloads and the client response checks, and the source of the MusicBrainz
  menu links. Flattening it would touch the schema, entities, API, UI and
  many tests for no behaviour change. Spec 09 can revisit it with the squash.
- Provenance: `metadataSources` and the schema enum drop `discogs`. The
  display order is user, unknown, MusicBrainz, locally inferred, so there is
  no precedence rule between catalogs. The catalog-versus-correction split
  (ADR 0002) is unchanged.
- Edition suggestions: Release cards no longer derive "Edition suggestions"
  from format descriptors. MusicBrainz descriptors are medium formats such as
  `12" Vinyl` that never matched the Edition patterns, so every suggestion
  came from Discogs. Packaging detection stays.
- Demo: the seed had no Discogs-only Releases. Its Albums stored an `artist`
  source key next to `musicbrainz`, which the response checks rejected; that
  key is dropped, so Albums store only `{ musicbrainz: id }`. Its Releases
  had no source IDs and now store `{ musicbrainz: id }` too.
- Also, at the user's request: the "Ambiguous match" line is restored on
  uncertain Release cards (separate commit, see 01's Answer).
- Tests: `tests/musicbrainz-only-data.test.ts` seeds pre-017 data, migrates
  and checks the routes in focused tests: a Copy and a wish of Discogs-only
  Releases keep Edition and Format; a Copy without Format evidence is
  removed; selections that already had an Edition keep it and existing
  Edition rows are reused; wishes merge with the union of their formats;
  Discogs IDs and values (also JSON `null`) and reconciliation entries are
  removed while collector corrections stay; and displayed columns and
  catalog Formats are recomputed. `tests/metadata-provenance.test.ts` covers MusicBrainz
  as the only catalog origin. `tests/demo-mode-seed.test.ts` checks that the
  demo has only MusicBrainz IDs. The browser tests no longer seed Discogs
  data and assert that cards show no Edition suggestions.
- Left for 03: migration 017 and its test name `discogs` (needed to find the
  data), so the final search needs an exception until spec 09 squashes the
  migrations. `docs/database.md` should mention migration 017.
