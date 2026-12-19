# Database schema and migrations

## SQLite data access

Discfolio uses MikroORM with its `better-sqlite3` driver, decorator-free
`defineEntity` schemas, repositories, and reviewed migrations. Persistence
stays on the Node.js server; client components receive plain data.

This choice was accepted on 2026-12-14 for a SQLite schema and DAO-style data
access compatible with Next.js standalone output. It provides schema and
repository tooling but introduces a native SQLite dependency and MikroORM's
unit-of-work model. Test standalone deployment when changing persistence.
See the [TypeORM and MikroORM comparison](research/typeorm-vs-mikroorm.md)
for the alternatives considered.

## Schema

The Library and Wishlist store album metadata, album artist credits, and
standard and named Editions with owned and desired Formats locally. Unlisted
Edition metadata remains while another Edition of the Album is saved. Removing
an Album's final normalized selection does not delete catalog metadata or
cached artwork.

Migration `009-create-edition-collection-model` adds the Edition, Copy, and
Wishlist selection tables and removes personal released-Format evidence.
Catalog Release Formats remain independent of owned Copies. Migration
`011-persist-artwork-independently` preserves cached images while decoupling
them from saved Albums so artwork remains available after collection removal.
Existing Library and Wishlist entries are shown in the editor and move to the
normalized tables only when their list is explicitly saved.
Migration `013-collection-entry-dates` adds nullable addition dates to Library
and Wishlist entries. Existing rows remain undated; the migration does not
infer dates from Album or Release metadata.
Migration `014-release-detail-metadata` adds Release media details and
classifications from the catalog.
Migration `015-cache-catalog-search-pages` persists completed Artist and Album
search pages independently, with timestamps for freshness and expiration.
Expired pages are removed during search-cache access; clearing search history
does not modify collection tables.

## Creating and applying migrations

Define entities with MikroORM's `defineEntity` and register them in
[src/db/config.ts](../src/db/config.ts). Generate and review schema changes
with:

```sh
npm run db:migration:create -- --name add-example
```

Generated filenames use a zero-padded index and a hyphenated description, such
as `001-create-library.ts`. Apply migrations locally with:

```sh
npm run db:migration:up
```

Both commands use `DISCFOLIO_CONFIG_DIR` and require the development
dependencies. Docker applies pending migrations automatically before starting
the application; local `npm start` and `npm run dev` do not. Back up existing
data before applying migrations. The generated schema snapshot is local and
ignored by Git; ensure it and the database reflect the current migrations
before generating another migration.

Migrations are append-only: never modify or delete an existing migration file.
Add a new migration for schema or data changes, including fixes to earlier
migrations. Databases that applied the earlier timestamp-named initial
migration are not automatically upgraded to the renamed migration.

## Database operations

To destroy the local database, stop the application and any other database
clients, back up any data you want to keep, and run `npm run db:destroy`. After
displaying the database path, the command requires typing `destroy`; it deletes
the SQLite database and its sidecar files. It uses `DISCFOLIO_CONFIG_DIR` when
set and does not remove a Docker named volume.

Run `npm run db:migration:up` to create a fresh database. The one-time
Edition-first prototype reset is separate from ordinary startup and refresh;
its backup, destructive scope, migration, and restoration procedures are
documented in [Edition-first collection reset](edition-first-collection-reset.md).
