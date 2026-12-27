# 01: Queue every database write

**Type:** implementation

**What to build:** Writes that arrive at the same moment all succeed. One shared helper runs one write unit at a time, and every write the running app makes goes through it, single statements included. See the [spec](../spec.md). The fix for [24/15](../../24-catalog-and-edition-correctness/issues/15-keep-a-save-from-failing-on-a-locked-database.md).

**Blocked by:** None

**Status:** resolved

- [x] Each pair of writes that the spec names, started in the same tick, succeeds in either order.
- [x] A failed write reaches its caller and does not stop later writes.
- [x] A write started inside another write cannot wait forever.
- [x] A check fails when code in `src/` writes without the queue.
- [x] No network call runs inside a queued write.
- [x] `docs/database.md` describes the queue and when to use it.

## Answer

Every write goes through `queueWrite(orm, (em) => ...)` in `src/db/write-queue.ts`. It runs one write at a time, in arrival order, each in a transaction of its own, single statements included. The queue is on `globalThis`. A failed write is rolled back, rejects to its caller, and the next one runs.

- **Nesting throws** a clear error instead of joining the outer write: the inner call has its own connection, so its work could not be part of the outer transaction. Functions that write inside a caller's transaction, such as `deriveEditions`, take its entity manager. Work that a write started without waiting for it may queue once that write has ended.
- **What enforces it:** the lint rule `discfolio/queued-writes` refuses MikroORM's writing methods and raw SQL other than a literal `select` in `src/`, unless they are called on the entity manager of a queued write. The type `WriteEntityManager`, which only `queueWrite` makes, stops callers from passing another one. The rule goes by method names on direct calls, so indirect forms remain gaps, a write through a destructured method for example.
- **Network:** no request runs inside a queued write. The artwork refresh downloads before its transaction already. A test lets every catalog and artwork response of a discovery and of the start of a refresh wait for another save.
- **Outside the queue:** only the startup migration, which every launcher awaits before it starts the server. The demo seed runs before the server or in its own process, but uses the queue because it derives Editions.

Tests seen failing first:

- `tests/concurrent-writes.test.ts`, before any change: all seven pairs, with "database is locked" for one of the two. The pairs of saves and renames failed after 55 to 80 ms, those with a discovery or refresh after about 5.6 s.
- `tests/write-queue.test.ts`, with a `queueWrite` that only opened a transaction: the order was interleaved, and the write after a failed one got "database is locked". Without the nesting check, the nested write timed out. Without marking a write as ended, the late write was refused.
- `tests/queued-writes-lint.test.ts`, with the rule off: none of the 18 writes outside the queue was refused.

### Added after the review

- **A read inside a queued write that opens the database throws.** Before, it waited for the connection that the write holds, and every later write waited behind it until a restart. The guard is in `createDatabaseConfig`, which every connection is opened with. It does not see `orm.em.fork()` on a connection that is already open; the lint rule refuses that, and `MikroORM.init`, inside a `queueWrite` callback or a function that takes a `WriteEntityManager`.
- **Work that outlives its write uses its own connection.** `queueWrite` forks with `disableContextResolution`, which fixes the late write. A late read still went to the first write's connection, so the callback also runs outside MikroORM's transaction context.
- **The lint rule also refuses** a dynamic `import()` of the SQLite driver, an angle-bracket assertion to `WriteEntityManager`, and calls on the migrator, the schema generator and a seeder.

Tests seen failing first: `listEditions` inside a queued write timed out (`tests/concurrent-writes.test.ts`); the late work read and wrote the first write's database instead of its own, and with `disableContextResolution` alone still read it (`tests/write-queue.test.ts`); the lint rule accepted the five new writes and the four reads beside a write (`tests/queued-writes-lint.test.ts`).
