# 12: Drop the Release scope of classifications

**Type:** follow-up

Found while building [03](./03-use-strict-mbids-and-drop-release-level-types.md).
Classifications now come only from the Release Group, so nothing makes one with
`appliesTo: 'release'` any more. The scope is still in the types and code that
store and show classifications: `src/db/entities.ts`, `src/library/schemas.ts`,
`src/library/release-presentation.ts` and `src/app/albums/[id]/release-row.tsx`,
with tests in `tests/release-order.test.ts` and
`tests/release-discovery-browser.app.test.ts`.

**Blocked by:** 03

**Status:** needs-triage

- [ ] Decide whether to drop `appliesTo`, and what to do with stored
      classifications that have the `release` scope.
