# 01: Remove the Edition-first collection reset

**Type:** implementation

**What to build:** No trace of the one-time Edition-first collection reset remains: its destructive command, npm script, document, test and every mention outside earlier epics are gone.

**Blocked by:** None (can start immediately). Epic 08 must be resolved first.

**Status:** resolved

- [x] Delete the reset script, its npm script, the reset document and the test case that runs the script.
- [x] Remove every reference to the reset from the database docs and other current docs; earlier epics stay as they are.
- [x] The destroy command and the migration create and up commands keep working.
- [x] Every check in [development conventions](../../../conventions.md) passes locally.

## Answer

- Deleted `scripts/reset-edition-first-collection.mjs`, the
  `db:reset-edition-first-collection` npm script, `docs/edition-first-collection-reset.md`
  and the "one-time reset" test case in `tests/collection-model.test.ts`
  (with the imports only it used).
- `docs/database.md` no longer mentions the reset; its "Database operations"
  section keeps the destroy and `db:migration:up` instructions. No other
  current doc, source file or config referred to it.
- `git grep -i -E "edition-first[- ](collection[- ])?reset|reset-edition|reset-complete|before-edition|one-time reset|prototype reset"`
  outside `docs/epics/0[1-8]*` finds only epic 09's own planning docs.
- `npm run db:migration:up`, `npm run db:migration:create -- --name … --blank`
  and `npm run db:destroy` were run against a temporary `DISCFOLIO_CONFIG_DIR`
  and work as before.
