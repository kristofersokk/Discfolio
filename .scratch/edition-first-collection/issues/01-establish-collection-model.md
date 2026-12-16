# 01: Establish the Edition-first collection model

**Type:** implementation

**Status:** ready-for-agent

**What to build:** Create the persistent data model and migration path needed
for Editions, catalog Releases, individual owned Copies, and independent
Wishlist desires. Remove the old personal released-Format evidence model from
the application. Add an explicit, documented, one-time prototype reset that
allows backup and clearly describes its destructive scope without running
during ordinary startup or refresh.

**Blocked by:** None (can start immediately).

- [ ] Append-only migrations add the Edition, Release, Copy, and Wishlist
  selection structures needed by this effort.
- [ ] Existing migrations remain unchanged, and migration behavior is reviewed
  against representative isolated databases.
- [ ] Personal released-Format evidence is no longer stored or exposed as
  ownership.
- [ ] Catalog Release Format attributes remain separate from owned Copies.
- [ ] The reset operation is explicit, one-time, documented, and never runs
  automatically.
- [ ] The reset documentation describes backup, destructive scope, migration,
  and restoration procedures.
- [ ] Tests prove normal startup and ordinary refresh do not destroy data.
