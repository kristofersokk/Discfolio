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
  independent owned and desired formats for each Edition, which Release
  discovery derives from the Releases' tracklists.
  Completely loaded discographies are stored with their Artist, so an artist
  page opens without MusicBrainz. So are the Artist's image and description,
  from Wikimedia Commons and the English Wikipedia through the Artist's
  Wikidata item, and that an Artist has none.
  Confirmed album eligibility evidence is retained for offline artist pages;
  unknown catalog status is not treated as proof of ineligibility. Every
  launcher applies pending migrations before application startup; saved details and
  entries are usable offline.
- Catalog Releases come from MusicBrainz only and keep their MusicBrainz ID
  in the source-identity field; see
  [ADR 0004](adr/0004-musicbrainz-only-catalog.md).
- Explicit metadata refresh proceeds in resumable batches and preserves
  collector corrections. Price search is not implemented.
- The production build uses Next.js standalone output. Docker Compose runs
  the application with a persistent volume for its configuration directory.

See the [local development](development.md) and [Docker deployment](deployment.md)
guides for setup and operating instructions.

## Open design questions

- How should price information enter the system?

These questions remain unresolved.
