# Architecture

This page describes what exists today, not a target architecture. Update it
when the system changes; record significant rationale separately in
[decisions](decisions/README.md).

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
- The health endpoint opens a local SQLite database through MikroORM, checks
  SQLite's schema counter, and closes the connection.
- MikroORM repositories store saved album metadata, album artist credits, and
  independent owned and desired formats for the standard and named editions.
  Confirmed album eligibility evidence is retained for offline artist pages;
  unknown catalog status is not treated as proof of ineligibility. Docker
  applies pending migrations before application startup; saved details and
  entries are usable offline.
- Explicit metadata refresh proceeds in resumable batches and preserves
  collector corrections. Price search is not implemented.
- The production build uses Next.js standalone output. Docker Compose runs
  the application with a persistent volume for its configuration directory.

See the [local development](development.md) and [Docker deployment](deployment.md)
guides for setup and operating instructions.

## Open design questions

- How should price information enter the system?

These questions remain unresolved.
