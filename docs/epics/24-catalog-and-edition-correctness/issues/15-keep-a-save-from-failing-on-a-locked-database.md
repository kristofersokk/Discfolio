# 15: Keep a save from failing on a locked database

**Type:** follow-up

Found while building [07](./07-remove-unreferenced-editions-in-one-statement.md).
The app runs SQLite in its default rollback journal (`journal_mode` is
`delete`), and derivation runs inside a transaction that reads before it writes.
Once that transaction has read, a write on another connection cannot commit
until it ends. better-sqlite3 waits for the lock synchronously, so when both
requests run in the same Node.js process the wait also stops the transaction
it waits for. After 5 seconds the write fails with `database is locked`.

Measured with two MikroORM connections in one process, one holding a
transaction that had only read: the other's write failed after 5.6 seconds. So
a save during a discovery or refresh can still fail, against user story 12 of
the [spec](../spec.md), although the foreign key error of 07 is gone. Not
reproduced through the running app.

**Blocked by:** 07

**Status:** needs-triage

- [ ] Decide how concurrent requests share the database, for example by queueing
      write transactions in the process, or with WAL. WAL alone is not enough: a
      transaction that has read and then writes fails at once if another
      write committed in between, so it would also have to begin with
      `begin immediate`.

## Comments

2026-12-27: Findings of the epic's review.

- **Cause, reproduced.** Every request opens its own connection
  (`MikroORM.init`), and transactions start with a plain `begin`. better-sqlite3
  waits for a lock synchronously, which blocks the event loop, so the
  transaction it waits for cannot finish.
- **Two requests started in the same tick:**
    - save + save on different Albums: the second fails after about 60 ms;
    - rename + save: the rename fails after about 40 ms;
    - discovery or refresh + save: the discovery or refresh fails after about
      5.6 seconds, with the whole server frozen.

    Saves started 0 to 90 ms after a discovery succeeded 31 of 31 times, so it
    needs nearly simultaneous requests.

- **What does not work:** WAL with `begin immediate` (4 of 4 rounds failed), and
  queueing only the transactional calls (4 of 4 failed, because of the
  single-statement upsert in `src/library/release-discovery.ts`).
- **Recommended:** one in-process queue for all database writes, single
  statements included, kept on `globalThis`, with reads outside it. A prototype
  ran 15 rounds of discovery + refresh + two saves: 60 of 60 succeeded in
  2.5 seconds, and the longest wait was 11 ms. It costs one helper and changes
  in about seven files, with no schema change.
- **Risks:**
    - a nested queued write waits forever, so the helper must detect nesting
      (`AsyncLocalStorage`);
    - no network call may run inside a queued unit;
    - a future write that skips the helper brings the bug back, so give it one
      access point or a lint rule;
    - a second process is not covered.

2026-12-27: The user decided that all database writes go through one in-process
queue, as recommended above. The work gets its own ticket in a new epic after
epic 24 has landed.
