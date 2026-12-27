# 07: Drop the Release scope of classifications

**Type:** implementation

**What to build:** The fix for [24/12](../../24-catalog-and-edition-correctness/issues/12-drop-the-release-scope-of-classifications.md). Remove `appliesTo` from classifications: in `src/catalog/musicbrainz.ts`, `src/db/entities.ts`, `src/library/schemas.ts`, `src/library/release-presentation.ts` and `src/app/albums/[id]/release-row.tsx`, with their tests. See the [spec](../spec.md).

**Blocked by:** None

**Status:** ready-for-agent

- [ ] No code or test names `appliesTo`, apart from the test below.
- [ ] The metadata table shows a classification by its name alone, such as "Album".
- [ ] A stored classification that still has the field is read without an error. No migration is added.
