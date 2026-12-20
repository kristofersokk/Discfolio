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
      a Copy with no Format evidence is removed. Recorded as
      [04](./04-triage-discogs-copies-without-format-evidence.md).
    - Wishes keep their formats (`[]`, any Format). If the Edition already has
      a wish without a Release, the converted wish is dropped.
    - Then Discogs-only Releases and their cached artwork are deleted, and the
      `discogs` key is removed from `source_ids` and from every
      `metadata_values` field of saved Albums and Releases. Collector
      corrections and legacy `unknown` values stay. `down()` cannot restore
      the data.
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
- Demo: the seed had no Discogs-only Releases. It now stores only
  `{ musicbrainz: id }` for Albums, dropping an `artist` key that the
  response checks rejected, and for Releases, which had no source IDs.
- Also, at the user's request: the "Ambiguous match" line is restored on
  uncertain Release cards (separate commit, see 01's Answer).
- Tests: `tests/musicbrainz-only-data.test.ts` migrates a database with a
  Copy and a wish of Discogs-only Releases and checks the routes: they keep
  Edition and Format, no Discogs Release, ID or value remains, and collector
  corrections stay. `tests/metadata-provenance.test.ts` covers MusicBrainz
  as the only catalog origin. `tests/demo-mode-seed.test.ts` checks that the
  demo has only MusicBrainz IDs. The browser tests no longer seed Discogs
  data and assert that cards show no Edition suggestions.
- Left for 03: migration 017 and its test name `discogs` (needed to find the
  data), so the final search needs an exception until spec 09 squashes the
  migrations. `docs/database.md` should mention migration 017.
