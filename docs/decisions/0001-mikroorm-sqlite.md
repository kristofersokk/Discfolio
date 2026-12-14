# Use MikroORM for SQLite data access

Status: accepted
Date: 2026-12-14

## Context

Discfolio needs a SQLite schema layer and DAO-style data access. The collection
model remains undecided, and the application runs in Next.js standalone output.

## Decision

Use MikroORM with its `better-sqlite3` driver, decorator-free `defineEntity`
schemas, repositories, and reviewed migrations. Keep persistence on the Node.js
server and return plain data to client components.

## Consequences

The application gains a schema and repository framework but takes on a native
SQLite dependency and MikroORM's unit-of-work model. Define collection entities
and migrations when the domain model is ready. Test standalone deployment when
changing the persistence setup.

## Related

- [TypeORM and MikroORM comparison](../research/typeorm-vs-mikroorm.md)
