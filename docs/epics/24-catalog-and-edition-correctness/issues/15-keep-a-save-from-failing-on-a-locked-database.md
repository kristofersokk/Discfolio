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
