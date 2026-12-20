# 09: Linear automatic migrations

Status: ready-for-agent

## Problem Statement

The project still carries a one-time "Edition-first collection reset": a
standalone destructive command, an npm script, its own document, a test, and
mentions in the database docs. It was useful only once, during a prototype
change, and now confuses anyone reading the docs. There are also sixteen
migrations, several of which build tables and columns that later migrations
remove. Migrations are applied automatically only in Docker. With
`npm run dev` and `npm start`, a developer must remember to run them first, or
the app runs against an out-of-date schema.

## Solution

Remove everything related to the reset. Squash all migrations into one
baseline migration. While Discfolio is a prototype, that migration may be
edited again, as the database docs now state. Make `npm run dev` and
`npm start` apply pending migrations automatically before the server starts,
just as Docker does, so migrations are linear, mandatory and automatic
everywhere. Before applying pending migrations to an existing database, make a
timestamped backup of it.

## User Stories

1. As a self-hoster, I want pending migrations applied automatically when the app starts, so that I never run it against an old schema.
2. As a developer, I want `npm run dev` to apply pending migrations before starting, so that pulling new code is enough to keep my database current.
3. As a self-hoster, I want `npm start` to apply pending migrations before starting, so that it behaves like the Docker image.
4. As a self-hoster, I want a backup of my database made before pending migrations run, so that I can recover if a migration goes wrong.
5. As a self-hoster, I want no backup made when nothing is pending, so that backups do not pile up on every start.
6. As a self-hoster, I want the backup path printed, so that I know where to find it.
7. As a self-hoster, I want the app to refuse to start when a migration fails, and to say which one failed, so that it never runs on a half-migrated schema.
8. As a developer, I want a fresh database created and fully migrated on first start, so that there is no separate setup step.
9. As a developer, I want one baseline migration that builds the current schema directly, so that the schema is easy to read.
10. As a developer, I want the database docs to say migrations are not append-only until the first tagged release, so that I know the baseline may still change.
11. As a developer, I want the docs to tell me to destroy and recreate my local database after the baseline changes, so that I know how to recover.
12. As a maintainer, I want the reset command, its npm script, its document and its test removed, so that no dead maintenance path remains.
13. As a maintainer, I want the database docs to no longer describe individual historical migrations, so that they describe the current schema.
14. As a maintainer, I want the migration naming rules and generator to keep working, so that future migrations stay numbered and linear.
15. As a demo user, I want demo mode to keep starting from a fresh temporary database, so that the squash does not affect demos.
16. As a developer, I want a command that fills an empty local database with the demo collection, so that I can try the app with realistic data without starting demo mode.

## Implementation Decisions

- Delete the reset script, its npm script, the reset document, the test case
  that runs the script, and every reference to the reset in the database docs
  and elsewhere outside earlier epics.
- Squash all existing migrations into a single migration numbered `001`, with
  a descriptive hyphenated name that follows the migration naming rules. It
  creates the schema the entities describe after spec 08, with no data
  migrations. The generator's local schema snapshot is regenerated to match.
- Existing local databases are not upgraded. A database that applied the old
  migrations is recreated with the destroy command. The database docs say so,
  and say that migrations become append-only from the first tagged release.
- Startup migration: the server launcher used by `npm run dev` and
  `npm start` opens the configured database and applies pending migrations
  before Next.js starts. Docker keeps its current behaviour, ideally through
  the same code path, so all three behave the same.
- Backup: if the database file exists and at least one migration is pending,
  make a consistent SQLite backup beside the database, named with the
  database's name and a timestamp, before migrating. Print its path. A new
  database is not backed up. Old backups are not pruned automatically.
- On a migration failure, print the failing migration and the error, exit with
  a non-zero status, and leave the backup in place.
- The destroy command and the migration create and up commands stay.
  `db:migration:up` remains available for explicit use.
- Update the development and database docs: first start creates and migrates
  the database; the separate "apply migrations before dev" step is gone.
- Add `npm run db:seed-with-demo-data`. It creates and migrates the database
  in the configured directory through the startup migration path, then runs
  the existing demo seed. It refuses, with a non-zero exit, when the database
  already holds collection data. Demo mode keeps using the same seed.

## Testing Decisions

- Good tests start the real launcher or migrator against a temporary
  configuration directory and check the resulting database and files, not how
  the migrator is called.
- Prior art: the existing migration tests (naming, Format constraints), the
  ORM and standalone tests, and the demo-mode startup test.
- Cover these cases:
    - On a fresh directory, startup creates the database and applies the
      baseline, and no backup is made.
    - With a database that has a pending migration, startup makes exactly one
      backup and then migrates.
    - When nothing is pending, startup makes no backup.
    - A failing migration stops startup with a non-zero exit status.
- A test checks that the baseline migration produces the schema the entities
  describe, so that the two cannot drift silently.
- The migration naming test keeps passing for the baseline.
- The demo-data seed command runs against a temporary configuration
  directory: a missing or empty database is seeded with the demo collection,
  and a database with collection data is refused and left unchanged.

## Out of Scope

- Upgrading existing databases from the old migrations.
- Pruning or rotating backups.
- Making migrations append-only, which happens at the first tagged release.

## Further Notes

Depends on spec 08, so the baseline is squashed after the Discogs data paths
are gone. Later specs, such as 10 and 11, change the baseline migration in
place instead of adding new migrations, as long as Discfolio is still a
prototype.

Epic 08 added migration `017-keep-musicbrainz-catalog-data`, which cleans
Discogs data out of existing databases. Dev and demo databases start from
scratch after the squash, so the baseline carries none of it: drop migration
017, its test, its `docs/database.md` paragraph, and every other
Discogs-specific handling of rows or fields, including Discogs data seeded in
tests and the leftover-Discogs exceptions recorded in epic 08's ticket 03.
