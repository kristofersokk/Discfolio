# Architecture

This page describes what exists today, not a target architecture. Update it
when the system changes; record significant rationale separately in
[decisions](decisions/README.md).

## Current system

- A Next.js application provides a Library, a Wishlist placeholder, album
  search, a shared album detail page, and a health endpoint.
- Search and album lookup query MusicBrainz release groups through a
  process-wide rate-limited client. Search results load cover art directly
  from the Cover Art Archive without an application artwork cache.
- Zod schemas validate search input and album IDs at the server boundary;
  search input is also validated in the browser.
- The health endpoint opens a local SQLite database through MikroORM, checks
  SQLite's schema counter, and closes the connection.
- MikroORM repositories store saved album metadata, album artist credits, and
  owned formats for one standard edition per album. Reviewed migrations are
  applied explicitly; saved details and ownership are usable offline.
- Named editions, wishlist tracking, artwork caching, and price search are not
  implemented.
- The production build uses Next.js standalone output. Docker Compose runs
  the application with a persistent volume for its configuration directory.

See the [README](../README.md) for setup, paths, and operating instructions.

## Open design questions

- How should named editions, wishlist entries, and source evidence extend the
  current standard-edition model?
- How should price information enter the system?

These questions remain unresolved.
