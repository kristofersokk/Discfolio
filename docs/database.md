# Database schema and migrations

## SQLite data access

Discfolio uses MikroORM with its `better-sqlite3` driver, decorator-free
`defineEntity` schemas, repositories, and reviewed migrations. Persistence
stays on the Node.js server; client components receive plain data.

Test standalone deployment when changing persistence. The reasons for this
choice are recorded in [ADR 0001](adr/0001-mikroorm-with-sqlite.md).

## The write queue

Every write of the running app goes through `queueWrite` in
[src/db/write-queue.ts](../src/db/write-queue.ts), also one of a single
statement. It runs one write at a time, in the order they arrive, each in a
transaction of its own:

```ts
await queueWrite(orm, (em) => em.upsert(CachedArtworkEntity, artwork));
```

Each request opens its own connection, and better-sqlite3 blocks the event loop
while it waits for another connection's lock. Without the queue, the
transaction it waits for could not end, and one of two writes started together
failed with "database is locked", some after the server froze for 5 seconds.

- Write on the entity manager that `queueWrite` passes to its callback. Reads
  that decide what to write belong inside too; other reads stay outside the
  queue.
- Inside a queued write, read on that entity manager too, and never call a
  function that opens the database, such as `listEditions`. A read on another
  one may wait for the connection the write holds, and then no write runs again
  until a restart. `createDatabaseConfig` throws inside a queued write for this
  reason, but `orm.em.fork()` on an open connection does not.
- A write that fails is rolled back, its caller gets the error, and the next
  one runs.
- Never wait for the network inside a queued write, because every other write
  waits for it. Fetch first, then queue the write, and check inside it that what
  the fetch relied on still holds.
- `queueWrite` inside a queued write throws, as it would wait for itself
  forever. A function that writes as part of a caller's queued write takes the
  caller's entity manager as a `WriteEntityManager`, as `deriveEditions` does;
  the type checker refuses any other entity manager there.
- The lint rule `discfolio/queued-writes` refuses writing calls in `src/` on
  anything but these entity managers. It knows MikroORM's writing methods by
  name, and treats raw SQL as a write unless it is a literal that starts with
  `select`. Inside a queued write it also refuses `fork()` and `MikroORM.init`.

The startup migration stays outside the queue: it ends before the server
starts. The demo seed also runs before that or in a process of its own, and
uses the queue only because it derives Editions. The queue does not cover a
second process that writes to the same database.

## Schema

The Library and Wishlist store album metadata, album artist credits, and
owned and desired Formats locally. Editions are derived from the Releases'
tracklist fingerprints ([ADR 0005](adr/0005-editions-derived-from-tracklists.md)):
an `editions` row has an id, its Album, a `kind` (`standard`, `named` for
a keyword such as Deluxe, `expanded`, `unknown`, or `collector` for one the
collector made), its derived `name` and
the `track_count` of its tracklist (the track total most of its Releases
show, with repeated recordings counted each time), and each Release points at its Edition
through a nullable `edition_id`. Release discovery and refresh derive the
Editions again. Each group keeps the id of the stored Edition it shares the
most Releases with, so Copies and wishes keep their Edition when MusicBrainz
adds a Release; a group that shares none takes a stored Edition of its kind
and name, a Standard or Unknown group one of its kind, or else one without
Releases, such as the Unknown edition a selection created before discovery. A
derived Edition that no Release, Copy or wish uses is hidden, and the next
derivation removes it, unless it has a rename or a `release_moves` row waits in
it for a Release that is in another Album now: then it is kept, and a group of
its kind takes it, with the rename, when its Releases come back. Giving its
rename to another Edition removes it, with a move that waits in it. Editions stored before `track_count` counted tracks have the number of
recordings instead, so derivation looks for a stored Edition by either count.
Editions that share a name are told apart by the title of an extra Disc, else by
their Format, before the country, date or number. Ones stored before these two
details were used have a name such as "Expanded edition (+4 tracks, 2012-03-20)",
so derivation also looks for a stored Edition by the name of the former rules.
A derived Edition that no
group holds but that is still used is numbered, such as "Standard edition 2",
when another has its name. A derived name that matches one the collector gave
another Edition shown on the Album, compared without case, gives way: it gets
its track count, then a Disc title, Format, country or date, else a number, such
as "Deluxe edition (20 tracks)", until the collector's name is gone. Collector corrections are stored apart
from the derived values ([ADR 0002](adr/0002-separate-catalog-values-from-collector-corrections.md)):
an Edition's nullable `corrected_name` wins over its derived `name`, and a
`release_moves` row puts a Release in another Edition of its Album. Moves
are applied after every derivation and do not count when matching groups to
stored Editions; a move to the Edition the Release is derived into is
removed. A `collector` Edition is itself a correction: its `name` is the
collector's, it holds only the Releases moved into it, and derivation never
matches, renames or removes it; the collector deletes it once no Release, Copy
or wish uses it. Deleting the correction restores the derived result. Removing an Album's
final selection does not delete catalog metadata or cached artwork.

Owned Copies always refer to an Edition, and so do Wishlist selections, except an
Album wish: it has no `edition_id`, an Album has at most one, and derivation and
the removal of other entries leave it alone. The database refuses a second one
for the Album and a selection that names a Release without an Edition. Copies and
Wishlist selections with an Edition may also name a specific catalog Release; one
that names a Release follows it to its
derived Edition, and keeps its Edition when the Album no longer has the
Release. One for a whole Standard or Unknown edition follows that kind when
another Edition takes it; two wishes that meet there become one. Catalog Release Formats remain independent of owned Copies.
Cached artwork is stored independently of saved Albums, so it remains
available after collection removal. Copies and Wishlist selections have
nullable addition dates; an undated entry stays undated.
Releases keep media details and classifications from the catalog, which is
MusicBrainz only ([ADR 0004](adr/0004-musicbrainz-only-catalog.md)). Each
Release also keeps its Discs (position, format, title and track count), its
total track count and its tracklist fingerprint: the sorted set of recording
MBIDs on all its discs, pregap and data tracks included, stored as a JSON
array. The disc and track values have
per-source provenance in `metadata_values`, and their columns hold the
displayed values. Unknown values are null: a Release without media has no
discs, and a Release with a disc that lists no tracks has no total and no
fingerprint, which an empty list is not. The fingerprint alone has no
provenance in `metadata_values`: it is derived from the MusicBrainz
tracklist, not a catalog value a collector corrects, so a refresh with a
complete tracklist replaces it and one without keeps it. Releases also keep their
Packaging, disambiguation, barcode, labels with catalog numbers (JSON), every
release event as a country code and date (JSON), and MusicBrainz's data
quality (low, normal or high; another stored value reads as unknown), with
provenance in `metadata_values` in the same way. Empty values and
empty lists from MusicBrainz are stored as unknown (null), except an empty
barcode: it means that the Release has no barcode and is stored as an empty
string. Packaging `None` and a catalog number of `[none]` mean the same for
those details and are stored as they come. A refresh writes
only known values, so a missing detail keeps the stored one.
Completed Artist and Album search pages are cached independently, with
timestamps for freshness and expiration. Expired pages are removed during
search-cache access; clearing search history does not modify collection
tables.
An `artist_discographies` row holds an Artist's details with the complete
discography from the last load that finished: the Albums, the IDs of those hidden
because they are not eligible or of another type, whether MusicBrainz sent an
Album that could not be read, and when the load was completed. The server
collects a load's pages in memory and writes the row once, with the last page,
so an unfinished load leaves the row as it was. So does one during which
MusicBrainz got or lost an Album, and one that began before the load that is
stored. The row is not tied to saved Albums and does not expire. The eligibility
saved for a saved Album is newer and wins over it.
A `cached_artist_images` row holds an Artist's image with its credit, and an
`artists_without_image` row says that the Artist's sources have no image that
may be shown. A failure of a source, such as an answer that cannot be read,
stores neither. An update or a refresh of the discography sets `due` on that
row, so that the next request for the image looks again. The row stays as it is
when a source fails then.
An `artist_descriptions` row holds an Artist's description as Wikipedia sent it,
with the title and address of its article, or nothing but the Artist's ID when
there is no description. An introduction of more than 20,000 characters, likely a
whole article without headings, counts as none. The row has a `due` of its own
that works in the same way.

## Creating and applying migrations

Define entities with MikroORM's `defineEntity` and register them in
[src/db/config.ts](../src/db/config.ts). Generate and review schema changes
with:

```sh
npm run db:migration:create -- --name add-example
```

Generated filenames use a zero-padded index and a hyphenated description, such
as `002-add-example.ts`. Migrations are applied automatically on startup
(see below). To apply them explicitly, without a backup, run:

```sh
npm run db:migration:up
```

Both commands use `DISCFOLIO_CONFIG_DIR` and require the development
dependencies. The generated schema snapshot is local and
ignored by Git; ensure it and the database reflect the current migrations
before generating another migration.

The schema is built by one baseline migration,
`001-create-schema`. Its `up()` holds only `CREATE TABLE` and
`CREATE [UNIQUE] INDEX` statements, and its `down()` drops those tables.
`tests/baseline-migration.test.ts` checks that the baseline builds the schema
the entities describe.

Name every `CHECK` constraint and declare it under `checks` on its entity, with
the same name and expression as in the baseline. MikroORM reads the checks back
from the table's SQL, and misreads them, so that the next generated migration
rebuilds the table, unless the first `constraint` follows its comma on the same
line and no check has a space after a comma.

Migrations are not append-only until Discfolio's first tagged release. Until
then, change the baseline in place instead of adding a migration: a generated
migration shows the schema change, which is then written into the baseline's
`CREATE` statements before the generated file is deleted. After the baseline changes, recreate the local
database: run `npm run db:destroy`, then start the application, which creates
it from the baseline. Once
Discfolio has a tagged release, migrations become append-only: existing files
are never modified or deleted, and every schema or data change, including a fix
to an earlier migration, gets a new migration.

## Applying migrations on startup

`npm run dev`, `npm start` and the Docker image apply pending migrations
before the server starts, through the same code path
([src/db/startup-migration.ts](../src/db/startup-migration.ts)). There is no
separate setup step:

- With no database file in the configuration directory, or an empty
  (zero-byte) one, startup creates the database and applies every migration.
  Nothing is backed up.
- When the database file holds data and at least one migration is pending, startup
  first writes a consistent copy beside it with SQLite's `VACUUM INTO`, named
  with the database's name and a UTC timestamp, such as
  `discfolio-backup-20261221T103000123Z.sqlite`, and prints its path.
- When nothing is pending, no backup is made.
- When the backup fails, startup prints the error and exits with a non-zero
  status before applying any migration, without starting the server.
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

Start the application to create a fresh database.
