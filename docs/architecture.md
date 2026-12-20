# Architecture

This page describes what exists today, not a target architecture. Update it
when the system changes; record the rationale for significant decisions as
[ADRs](adr/).

## Current system

- A Next.js application provides Library and Wishlist views, album and artist
  search, artist discographies, a shared album detail page, and a health
  endpoint.
- Search, discography browsing, and album lookup query MusicBrainz through a
  process-wide rate-limited client. Artwork is fetched on demand from the
  Cover Art Archive through a validated Discfolio endpoint and cached locally
  independently of collection entries. Edition and Release artwork falls
  back to Album artwork when needed.
- Zod schemas validate search input and album IDs at the server boundary;
  search input is also validated in the browser.
- Demo mode uses a temporary SQLite database and a separate local mock catalog
  service. It seeds a 150-Album real-catalog fixture from verified MusicBrainz
  release-group identities, including 100 Library Albums and 50 distinct
  Wishlist Albums, plus representative verified MusicBrainz Release records for
  visual review. Copy and Wishlist entries keep an identified format or Release
  so collection constraints stay valid. Artwork is fetched lazily from the
  local mock service, and missing source artwork is surfaced as placeholders.
  The fixture is documented in
  [the real-catalog demo visual-review list](real-catalog-demo.md).
- The health endpoint opens a local SQLite database through MikroORM, checks
  SQLite's schema counter, and closes the connection.
- MikroORM repositories store saved album metadata, album artist credits, and
  independent owned and desired formats for the standard and named editions.
  Confirmed album eligibility evidence is retained for offline artist pages;
  unknown catalog status is not treated as proof of ineligibility. Docker
  applies pending migrations before application startup; saved details and
  entries are usable offline.
- Catalog Releases retain provider identities separately in the existing
  source-identity field. A Discogs-only selection stores its Discogs Release ID
  without inventing a MusicBrainz ID or assigning a local Edition; Library and
  Wishlist entries can reference that same Release. This uses the existing
  field without a database schema change and assumes public Discogs catalog
  IDs are stable and persistable. Discogs API details are fetched on demand and
  held only in the server's in-memory cache for at most six hours, not
  persisted with the collection. Unavailable details do not remove the saved
  selection or fall back to stale provider data. See
  [ADR 0004](adr/0004-musicbrainz-only-catalog.md), which removes Discogs.
- Cross-source Release reconciliation prefers unique explicit catalog links.
  Heuristic matches require the same Album, matching label and catalog number,
  at least one corroborating optional field, and a unique candidate on both
  sides; conflicts and ambiguity are left separate and flagged. Accepted
  matches move Copy and Wishlist references transactionally, retain both
  providers' identities and metadata provenance, and combine known formats
  and Release details without replacing existing same-source or user values.
  Incompatible Edition or source-identity assignments are flagged rather than
  merged. If later evidence no longer confirms an accepted match, its local
  reconciliation state is flagged. Reconciliation runs after a complete saved
  catalog discovery or refresh and after saving a Discogs Release. A proposed
  explicit link is re-verified against MusicBrainz before it can be used;
  ambiguous links and candidates with conflicting identities or Edition
  assignments remain separate.
- Explicit metadata refresh proceeds in resumable batches and preserves
  collector corrections. Price search is not implemented.
- The production build uses Next.js standalone output. Docker Compose runs
  the application with a persistent volume for its configuration directory.

See the [local development](development.md) and [Docker deployment](deployment.md)
guides for setup and operating instructions.

## Open design questions

- How should price information enter the system?

These questions remain unresolved.
