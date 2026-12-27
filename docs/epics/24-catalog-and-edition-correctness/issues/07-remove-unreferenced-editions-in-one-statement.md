# 07: Remove unreferenced Editions in one statement

**Type:** implementation

**What to build:** The fix for [11/12](../../11-derived-editions/issues/12-keep-derivation-from-removing-an-edition-being-saved.md). `deriveEditions` removes Editions without Releases that no Copy or wish references with one delete that checks for references in the same statement (`not exists`), so a selection saved in another request between loading and removing keeps its Edition instead of failing the `restrict` foreign key.

**Blocked by:** None

**Status:** resolved

- [x] A test adds a Copy to an empty Edition after derivation loads, and derivation keeps the Edition without an error.

## Answer

`deriveEditions` now flushes its changes and then removes the Album's unused
derived Editions with one `delete … where not exists …` over Releases, Copies
and wishes (`removeUnusedEditions` in `src/library/edition-derivation.ts`).
Collector-made Editions are excluded.

Tests in `tests/derived-editions.test.ts`: "an emptied Edition is kept when a
library entry is saved to it after derivation loaded the entries", and the same
for a wishlist entry. Each saves through a second connection when derivation
loads the wishes. Both failed first with `FOREIGN KEY constraint failed`. They
call `deriveEditions` outside a transaction, because inside one, as the app
runs it, SQLite's lock blocks the second connection; the save can then fail with
`database is locked` instead, which is
[15](./15-keep-a-save-from-failing-on-a-locked-database.md).

For 08:

- The delete reads the database, not the loaded entities. Point a Copy or wish
  at its new Edition before the final `em.flush()`, and the emptied Edition is
  removed without further code.
- The sets of current and referenced Editions are gone from `deriveEditions`;
  an emptied Edition is a `derived` one that no Release in `releases` points at
  after the moves are applied.
- A Copy or wish saved after derivation loaded the entries keeps its emptied
  Edition until the next derivation, which can then move it.
- A removed Edition stays in the entity manager's identity map, so do not use
  one after `deriveEditions` returns.
