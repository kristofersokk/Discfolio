# Database schema and migrations

## SQLite data access

Discfolio uses MikroORM with its `better-sqlite3` driver, decorator-free
`defineEntity` schemas, repositories, and reviewed migrations. Persistence
stays on the Node.js server; client components receive plain data.

Test standalone deployment when changing persistence. The reasons for this
choice are recorded in [ADR 0001](adr/0001-mikroorm-with-sqlite.md).

## Schema

The Library and Wishlist store album metadata, album artist credits, and
standard and named Editions with owned and desired Formats locally. Unlisted
Edition metadata remains while another Edition of the Album is saved. Removing
an Album's final normalized selection does not delete catalog metadata or
cached artwork.

Owned Copies and Wishlist selections refer to an Edition or a specific catalog
Release. Catalog Release Formats remain independent of owned Copies. Cached
artwork is stored independently of saved Albums, so it remains available after
collection removal. Library and Wishlist entries in the per-Album
tables are shown in the editor and move to the Edition, Copy and Wishlist
selection tables only when their list is explicitly saved. Library and
Wishlist entries have nullable addition dates; an undated entry stays undated.
Releases keep media details and classifications from the catalog, which is
MusicBrainz only ([ADR 0004](adr/0004-musicbrainz-only-catalog.md)).
Completed Artist and Album search pages are cached independently, with
timestamps for freshness and expiration. Expired pages are removed during
search-cache access; clearing search history does not modify collection
tables.

## Creating and applying migrations

Define entities with MikroORM's `defineEntity` and register them in
[src/db/config.ts](../src/db/config.ts). Generate and review schema changes
with:

```sh
npm run db:migration:create -- --name add-example
```

Generated filenames use a zero-padded index and a hyphenated description, such
as `002-add-example.ts`. Apply migrations locally with:

```sh
npm run db:migration:up
```

Both commands use `DISCFOLIO_CONFIG_DIR` and require the development
dependencies. Docker applies pending migrations automatically before starting
the application; local `npm start` and `npm run dev` do not. Back up existing
data before applying migrations. The generated schema snapshot is local and
ignored by Git; ensure it and the database reflect the current migrations
before generating another migration.

The schema is built by one baseline migration,
`001-create-schema`. Its `up()` holds only `CREATE TABLE` and
`CREATE [UNIQUE] INDEX` statements, and its `down()` drops those tables.
`tests/baseline-migration.test.ts` checks that the baseline builds the schema
the entities describe.

Migrations are not append-only until Discfolio's first tagged release. Until
then, change the baseline in place instead of adding a migration: a generated
migration shows the schema change, which is then written into the baseline's
`CREATE` statements before the generated file is deleted. After the baseline changes, recreate the local
database: run `npm run db:destroy`, then `npm run db:migration:up`. Once
Discfolio has a tagged release, migrations become append-only: existing files
are never modified or deleted, and every schema or data change, including a fix
to an earlier migration, gets a new migration.

## Database operations

To destroy the local database, stop the application and any other database
clients, back up any data you want to keep, and run `npm run db:destroy`. After
displaying the database path, the command requires typing `destroy`; it deletes
the SQLite database and its sidecar files. It uses `DISCFOLIO_CONFIG_DIR` when
set and does not remove a Docker named volume.

Run `npm run db:migration:up` to create a fresh database.
