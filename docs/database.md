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
Migration `017-keep-musicbrainz-catalog-data` makes MusicBrainz the only
stored catalog ([ADR 0004](adr/0004-musicbrainz-only-catalog.md)). A
Discogs-only Release is a catalog Release with a Discogs ID and no MusicBrainz
ID. Copies and Wishlist selections of such Releases keep their Edition and
Format without a specific Release: the selection's Edition, else the Release's
Edition assignment, else the Standard edition, creating missing Edition rows. A
Copy takes the first owned Format of the Release, its corrected formats, or its
stored Discogs formats; a Copy with no Format evidence is removed. An Edition
keeps at most one wish without a Release: when it already has one, or when
several converted wishes land on it, they merge into its existing wish, else
into the first converted wish, which takes the union of their Formats (any
Format if one of them allowed any). The migration then deletes Discogs-only
Releases and their cached artwork, and removes every stored Discogs ID and
metadata value and every reconciliation entry from saved Albums and Releases;
collector corrections and legacy unknown values stay. Displayed Album and
Release columns whose field held a Discogs value are recomputed from the
remaining values in display order, or emptied, a reconciled Release's
uncertain flag is recomputed from its status, and catalog Formats of the
affected Albums and named Editions are recomputed. It cannot be reverted.

## Creating and applying migrations

Define entities with MikroORM's `defineEntity` and register them in
[src/db/config.ts](../src/db/config.ts). Generate and review schema changes
with:

```sh
npm run db:migration:create -- --name add-example
```

Generated filenames use a zero-padded index and a hyphenated description, such
as `001-create-library.ts`. Migrations are applied automatically on startup
(see below). To apply them explicitly, without a backup, run:

```sh
npm run db:migration:up
```

Both commands use `DISCFOLIO_CONFIG_DIR` and require the development
dependencies. The generated schema snapshot is local and
ignored by Git; ensure it and the database reflect the current migrations
before generating another migration.

Migrations are not append-only yet. While Discfolio is a prototype, the
migrations may be squashed together and the squashed migration may be changed
again. After such a change, destroy and recreate the local database. Once
Discfolio has a tagged release, migrations become append-only: existing files
are never modified or deleted, and every schema or data change, including a fix
to an earlier migration, gets a new migration.

## Applying migrations on startup

`npm run dev`, `npm start` and the Docker image apply pending migrations
before the server starts, through the same code path
([src/db/startup-migration.ts](../src/db/startup-migration.ts)). There is no
separate setup step:

- With no database file in the configuration directory, startup creates the
  database and applies every migration. Nothing is backed up.
- When the database file exists and at least one migration is pending, startup
  first writes a consistent copy beside it with SQLite's `VACUUM INTO`, named
  with the database's name and a UTC timestamp, such as
  `discfolio-backup-20261221T103000123Z.sqlite`, and prints its path.
- When nothing is pending, no backup is made.
- When a migration fails, startup prints the failing migration and the error,
  keeps the backup, and exits with a non-zero status without starting the
  server. Restore by stopping Discfolio and replacing `discfolio.sqlite` with
  the backup, after removing its `-wal` and `-shm` sidecar files.

Old backups are never removed automatically; delete them when they are no
longer needed.

## Database operations

To destroy the local database, stop the application and any other database
clients, back up any data you want to keep, and run `npm run db:destroy`. After
displaying the database path, the command requires typing `destroy`; it deletes
the SQLite database and its sidecar files. It uses `DISCFOLIO_CONFIG_DIR` when
set and does not remove a Docker named volume.

Start the application to create a fresh database. The one-time
Edition-first prototype reset is separate from ordinary startup and refresh;
its backup, destructive scope, migration, and restoration procedures are
documented in [Edition-first collection reset](edition-first-collection-reset.md).
