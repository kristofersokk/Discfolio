# 07: Drop the Release scope of classifications

**Type:** implementation

**What to build:** The fix for [24/12](../../24-catalog-and-edition-correctness/issues/12-drop-the-release-scope-of-classifications.md). Remove `appliesTo` from classifications: in `src/catalog/musicbrainz.ts`, `src/db/entities.ts`, `src/library/schemas.ts`, `src/library/release-presentation.ts` and `src/app/albums/[id]/release-row.tsx`, with their tests. See the [spec](../spec.md).

**Blocked by:** None

**Status:** resolved

- [x] No code or test names `appliesTo`, apart from the test below.
- [x] The metadata table shows a classification by its name alone, such as "Album".
- [x] A stored classification that still has the field is read without an error. No migration is added.

## Answer

A classification is now only `{ name }` in the catalog client, the entity and `catalogReleaseSchema`. The metadata table and the chips both list `releaseClassificationNames` (`src/library/release-presentation.ts`), so the table reads "Album", or "Album, Single" for several.

A stored value with `appliesTo` stays as it is until the next refresh of its Release; the schema drops the field when the page reads it. Old values could name a type twice, once per scope, so each name is still listed once, in the stored order. The rule that put Album-group names before Release names went with the scope. The [user guide](../../../user-guide.md) no longer says that classifications are labeled with their scope.

**Tests seen failing first:** in `tests/release-discovery.test.ts`, `tests/album-search.test.ts` and `tests/musicbrainz-validation.test.ts` the classifications still had `appliesTo`; in `tests/release-order.test.ts` the chips of unscoped classifications were missing; `tests/release-discovery-browser.app.test.ts`, which now also checks the metadata table's row, timed out because the page refused Releases without the field. The check that a stored value with the field is read, in `tests/release-discovery.test.ts`, comes after the assertion that failed there, so it was not itself seen failing.
