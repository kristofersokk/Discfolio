# 02: Squash migrations into one baseline

**Type:** implementation

**What to build:** One migration numbered `001`, with a descriptive hyphenated name, builds the current schema directly, with no data migrations. A test guarantees that it matches the schema the entities describe, and the database docs explain that the baseline may still be edited before the first tagged release and that an old local database must be destroyed and recreated.

**Blocked by:** 01: Remove the Edition-first collection reset.

**Status:** ready-for-agent

- [ ] Replace all existing migrations with a single `001` baseline that follows the migration naming rules and creates the schema the entities describe after epic 08.
- [ ] The baseline's `up()` contains only `CREATE TABLE` statements (columns, keys, defaults and `CHECK` constraints written in) and `CREATE [UNIQUE] INDEX` statements: no `ALTER TABLE`, no table rebuilds, and no `INSERT`, `UPDATE` or `DELETE`. Its `down()` only drops what `up()` creates.
- [ ] Regenerate the migration generator's local schema snapshot to match.
- [ ] Add a test that applies the baseline to a fresh database and checks it against the schema the entities describe, so the two cannot drift silently.
- [ ] The migration naming and Format-constraint tests pass for the baseline; the generator still numbers a new migration `002`.
- [ ] Database docs: migrations are not append-only until the first tagged release; after the baseline changes, recreate the local database with the destroy command; individual historical migrations are no longer described.
- [ ] Demo mode still starts from a fresh temporary database.
- [ ] Drop everything Discogs-specific along with the old migrations: migration 017 and its test (`tests/musicbrainz-only-data.test.ts`), the migration 017 paragraph in `docs/database.md`, and Discogs data seeded in other tests. Browser-test guards that assert no Discogs text or requests may stay. Afterwards, `git grep -i discogs` outside `docs/epics/` and ADR 0004 finds only those guards.
