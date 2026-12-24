# 06: Drop the pre-schema leniencies from the narrowed schemas

**Type:** follow-up

Found while building [02](./02-validate-musicbrainz-responses-with-generated-schemas.md).
To keep behaviour unchanged, the narrowed schemas in
`src/catalog/musicbrainz.ts` accept two things that the generated schemas
and MusicBrainz do not:

- **MBIDs.** The generated `zMbid` accepts only lowercase version 4 UUIDs, as
  MusicBrainz issues them. The narrowed schemas use `albumIdSchema` instead,
  which accepts any UUID-shaped ID in either case, because the test fixtures
  use IDs such as `00000000-0000-0000-0000-000000000001`.
- **Release types.** A Release search result is read for `primary-type`
  and `secondary-types` on the Release itself, which MusicBrainz serializes
  only on the Release Group. `tests/album-search.test.ts` has a Release with
  `'primary-type': 'Single'` and asserts its `release` classification.

**Blocked by:** None.

**Status:** needs-triage

- [ ] Decide whether to move the fixtures to version 4 MBIDs and use
      `zMbid`, and whether the Release-level classification is still needed.
- [ ] Drop the leniencies that are not needed, with the fixtures and tests
      updated to match.

## Comments

- 2026-12-25: Decided in the follow-up triage; replaced by [24/03](../../24-catalog-and-edition-correctness/issues/03-use-strict-mbids-and-drop-release-level-types.md), which resolves this issue.
