# Architecture

This page describes what exists today, not a target architecture. Update it
when the system changes; record significant rationale separately in
[decisions](decisions/README.md).

## Current system

- A Next.js application serves a landing page and a health endpoint.
- The health endpoint opens a local SQLite database through MikroORM, checks
  SQLite's schema counter, and closes the connection.
- MikroORM provides entity, repository, and migration tooling. No collection
  entities or migrations have been defined yet.
- Collection tracking and price search are not implemented.
- The production build uses Next.js standalone output. Docker Compose runs
  the application with a persistent volume for its configuration directory.

See the [README](../README.md) for setup, paths, and operating instructions.

## Open design questions

- How should collection data be modeled and stored?
- How should price information enter the system?

These questions are unresolved; the current SQLite connectivity check does not
by itself define the eventual data model or integration design.
