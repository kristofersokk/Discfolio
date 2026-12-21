# 02: Squash migrations into one baseline

**Type:** implementation

**What to build:** One migration numbered `001`, with a descriptive hyphenated name, builds the current schema directly, with no data migrations. A test guarantees that it matches the schema the entities describe, and the database docs explain that the baseline may still be edited before the first tagged release and that an old local database must be destroyed and recreated.

**Blocked by:** 01: Remove the Edition-first collection reset.

**Status:** resolved

- [x] Replace all existing migrations with a single `001` baseline that follows the migration naming rules and creates the schema the entities describe after epic 08.
- [x] The baseline's `up()` contains only `CREATE TABLE` statements (columns, keys, defaults and `CHECK` constraints written in) and `CREATE [UNIQUE] INDEX` statements: no `ALTER TABLE`, no table rebuilds, and no `INSERT`, `UPDATE` or `DELETE`. Its `down()` only drops what `up()` creates.
- [x] Regenerate the migration generator's local schema snapshot to match.
- [x] Add a test that applies the baseline to a fresh database and checks it against the schema the entities describe, so the two cannot drift silently.
- [x] The migration naming and Format-constraint tests pass for the baseline; the generator still numbers a new migration `002`.
- [x] Database docs: migrations are not append-only until the first tagged release; after the baseline changes, recreate the local database with the destroy command; individual historical migrations are no longer described.
- [x] Demo mode still starts from a fresh temporary database.
- [x] Drop everything Discogs-specific along with the old migrations: migration 017 and its test (`tests/musicbrainz-only-data.test.ts`), the migration 017 paragraph in `docs/database.md`, and Discogs data seeded in other tests. Browser-test guards that assert no Discogs text or requests may stay. Afterwards, `git grep -i discogs` outside `docs/epics/` and ADR 0004 finds only those guards.

## Answer

- Baseline: `migrations/001-create-schema.ts` replaces migrations 001–017.
  Its `up()` has 14 `CREATE TABLE` and 12 `CREATE [UNIQUE] INDEX`
  statements and nothing else; `down()` drops the 14 tables.
- Compared with a database built by the old 001–017 (`sqlite_master` with
  quoting and whitespace stripped, plus `table_info`, `foreign_key_list` and
  `index_list`/`index_xinfo` of every table), the only difference is
  intended: the text primary keys of `cached_artist_images` and
  `catalog_search_cache` are now `NOT NULL`, as the entities describe.
  Column order, types, defaults, foreign keys with their actions, `CHECK`
  constraints and indexes are unchanged.
- Entities now match that schema: `EditionEntity`, `CopyEntity` and
  `WishlistSelectionEntity` foreign keys have `updateRule('cascade')`, and
  `CatalogSearchCacheEntity` declares its `completed_at` index. This changes
  no queries.
- `tests/baseline-migration.test.ts` applies the migrations to a fresh
  database and compares it with a database the entities create: columns,
  foreign keys and indexes, and every `CHECK` in the generator's
  `TABLE_CHECKS` (now exported) and no others. One named exception: the
  `release_discovery` foreign key, which the entity does not map
  ([08](./08-release-discovery-entity-omits-its-foreign-key.md)).
- `tests/migration-naming.test.ts` expects only `001-create-schema`, and a
  new test checks that the next generated migration is `002-…`. The
  Format-constraint tests pass unchanged. The local schema snapshot was
  regenerated from the entities; `npm run db:migration:create` then reports no
  changes.
- Tests: deleted `tests/musicbrainz-only-data.test.ts`. Tests that built
  legacy states and then migrated now apply the baseline and seed current
  rows: `artwork` (dropped the 011 cached-artwork upgrade check),
  `collection-model` (dropped the `user_formats` removal checks),
  `editions`, `eligibility`, `metadata-refresh` (seeds the values 012
  used to backfill) and `wishlist`. `artist-browser`, `browser`,
  `library` and the rest only swap the migration list for the baseline.
- Docs: `docs/database.md` describes the current schema instead of
  individual migrations, drops the migration 017 paragraph, and explains the
  baseline, editing it in place until the first tagged release, and recreating
  the local database with `npm run db:destroy`. `docs/conventions.md`
  matches.
- `npm run demo` starts from a fresh temporary database with the baseline.
- Discogs search:

    ```sh
    git grep -n -i discogs -- . ':!docs/epics' ':!docs/adr/0004-musicbrainz-only-catalog.md'
    ```

    Only the browser guards remain: `tests/exact-release-browser.test.ts` (3)
    and `tests/release-discovery-browser.test.ts` (5).

- Follow-ups: [07](./07-generator-misreads-table-level-checks.md),
  [08](./08-release-discovery-entity-omits-its-foreign-key.md) and
  [09](./09-artist-browser-scroll-restoration-test-is-flaky.md).
- Checks: `npm run format:check`, `npm run lint`, `npm run typecheck`,
  `npm test`, `npm run build` and `npm run test:standalone` pass locally,
  after merging 03 and 04. The artist-browser test is flaky on the
  integration branch too and passes on rerun ([09](./09-artist-browser-scroll-restoration-test-is-flaky.md)).
