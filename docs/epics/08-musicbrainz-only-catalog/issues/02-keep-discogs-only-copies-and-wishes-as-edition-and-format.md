# 02: Keep Discogs-only Copies and wishes as Edition and Format, and drop stored Discogs data

**Type:** implementation

**What to build:** A Copy or Wishlist selection that pointed at a Discogs-only Release is kept as a Copy or wish of its Edition and Format with no specific Release. Discogs-only Releases and stored Discogs IDs are gone, Discogs is no longer a provenance origin or a source-ID key, metadata tables show MusicBrainz values and collector corrections only, and Edition suggestions that came only from Discogs format descriptors are removed. The demo collection contains no Discogs-only Releases.

**Blocked by:** 01: Remove Discogs Releases and cross-source reconciliation from the product.

**Status:** ready-for-agent

- [ ] Edit the existing migrations and seed data (migrations are not append-only yet) so that Copies and selections referencing a Discogs-only Release have the Release cleared and keep Edition and Format, then Discogs-only Releases and Discogs IDs are removed.
- [ ] Remove the Discogs key from the provider-keyed source-ID map. Decide whether the map keeps its shape and record the decision and reason in the Answer.
- [ ] Drop Discogs as a provenance origin and the precedence rule between catalogs; keep the catalog-versus-correction split (ADR 0002).
- [ ] Remove Discogs-only Edition suggestions.
- [ ] Remove Discogs-only Releases from the demo fixtures and seed.
- [ ] Tests cover a Copy and a wish of a Discogs-only Release surviving as Edition and Format, and metadata provenance with MusicBrainz as the only catalog source.
