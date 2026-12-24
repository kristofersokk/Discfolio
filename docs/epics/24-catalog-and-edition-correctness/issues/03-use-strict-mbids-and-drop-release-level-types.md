# 03: Use strict MBIDs and drop Release-level types

**Type:** implementation

**What to build:** The fix for [10/06](../../10-generated-musicbrainz-schemas-and-release-metadata/issues/06-drop-pre-schema-leniencies-from-narrowed-schemas.md). Move the test fixtures to version 4 lowercase MBIDs and use the generated `zMbid` in the narrowed schemas in `src/catalog/musicbrainz.ts` instead of `albumIdSchema`. Stop classifying Release search results by Release-level `primary-type` and `secondary-types`, which MusicBrainz serializes only on the Release Group, and update `tests/album-search.test.ts`. Resolve 10/06 with this ticket.

**Blocked by:** None

**Status:** ready-for-agent

- [ ] The narrowed schemas use `zMbid` and reject a non-version-4 ID.
- [ ] No code reads types from a Release itself.
- [ ] 10/06 is resolved.
