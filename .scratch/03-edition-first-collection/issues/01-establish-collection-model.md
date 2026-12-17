# 01: Establish the Edition-first collection model

**Type:** implementation

**Status:** resolved

**What to build:** Create the persistent data model and migration path needed
for Editions, catalog Releases, individual owned Copies, and independent
Wishlist desires. Remove the old personal released-Format evidence model from
the application. Add an explicit, documented, one-time prototype reset that
allows backup and clearly describes its destructive scope without running
during ordinary startup or refresh.

**Blocked by:** None (can start immediately).

- [x] Append-only migrations add the Edition, Release, Copy, and Wishlist
      selection structures needed by this effort.
- [x] Existing migrations remain unchanged, and migration behavior is reviewed
      against representative isolated databases.
- [x] Personal released-Format evidence is no longer stored or exposed as
      ownership.
- [x] Catalog Release Format attributes remain separate from owned Copies.
- [x] The reset operation is explicit, one-time, documented, and never runs
      automatically.
- [x] The reset documentation describes backup, destructive scope, migration,
      and restoration procedures.
- [x] Tests prove normal startup and ordinary refresh do not destroy data.

## Answer

Migration `009-create-edition-collection-model` adds normalized Edition, Copy,
and Wishlist-selection tables while preserving the existing catalog Release
store. It removes the obsolete personal released-Format evidence columns
without changing earlier migrations. New Copy constraints distinguish
unspecified-Release Formats from exact-Release selections, and the Wishlist
stores independent Format preferences.

The old evidence controls and API fields are removed. A separate, confirmed
one-time reset creates a SQLite backup, replaces the database, and applies
migrations; it is documented in
[`docs/edition-first-collection-reset.md`](../../../docs/edition-first-collection-reset.md)
and never runs during startup or refresh. Existing Library and Wishlist
workflows remain in place until their dependent implementation tickets consume
the new model.

Validation covered isolated migration/startup/refresh/reset behavior, migration
constraint preservation, the full test suite, lint, formatting, type checking,
production build, and standalone deployment.
