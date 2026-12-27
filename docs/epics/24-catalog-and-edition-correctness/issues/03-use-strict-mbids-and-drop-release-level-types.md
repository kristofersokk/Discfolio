# 03: Use strict MBIDs and drop Release-level types

**Type:** implementation

**What to build:** The fix for [10/06](../../10-generated-musicbrainz-schemas-and-release-metadata/issues/06-drop-pre-schema-leniencies-from-narrowed-schemas.md). Move the test fixtures to version 4 lowercase MBIDs and use the generated `zMbid` in the narrowed schemas in `src/catalog/musicbrainz.ts` instead of `albumIdSchema`. Stop classifying Release search results by Release-level `primary-type` and `secondary-types`, which MusicBrainz serializes only on the Release Group, and update `tests/album-search.test.ts`.

**Blocked by:** None

**Status:** resolved

- [ ] The narrowed schemas use `zMbid` and reject a non-version-4 ID.
- [x] No code reads types from a Release itself.

## Answer

The narrowed schemas use the generated `zMbid`, and Release classifications
come only from the Release Group's types.

The first criterion is left unticked because only its first half is met.
`zMbid` is lowercase and rejects malformed IDs such as
`00000000-0000-0000-0000-000000000001`, but it accepts every valid UUID version,
although its description says version 4. That is needed: MusicBrainz has
version 3 MBIDs, such as `86b4651b-a6ea-3ac2-ba99-dcac079938d2` (No Jacket
Required, in the demo data). One rejected ID in a search page makes the whole
page invalid, so requiring version 4 would break searches for such Albums.

The made-up IDs in the tests and `scripts/check-standalone.mjs` are now version
4; the demo's IDs were already valid. IDs from the user and from URLs still go
through `albumIdSchema`, which accepts either case.

Seen failing first: "only lowercase MBIDs are accepted as IDs"
(`tests/musicbrainz-validation.test.ts`, missing rejection of the version 0 ID)
and "catalog release discovery maps supported formats and paginates"
(`tests/album-search.test.ts`, a Release-level `Single` was still classified).

[12](./12-drop-the-release-scope-of-classifications.md) records the `release`
scope of classifications, which nothing produces any more.
