# 28: Check levels — issue map

## Decisions-so-far

- The [spec](./spec.md) defines the scope.
- 04 comes first: 01 sorts the app tests by the per-file timings it records.
- Then the tickets run in order: 02 needs the `.app.test.ts` names and guard from 01, and 03 documents the commands 02 adds.
- [04](./issues/04-record-check-and-test-file-timings.md): every check run writes `summary.json` and every test run writes `test-timings.json`, both in `.scratch/check-logs/`.
- [01](./issues/01-name-app-tests-and-guard-them.md): 14 files are app tests, guarded by `npm run apptest:check`. The slow files left in the normal level wait for the one-second MusicBrainz request spacing against a local fake; 02 removes that wait in tests only.
- [02](./issues/02-add-quick-and-normal-check-levels.md): `npm run check:quick` and `npm run check:normal` select the levels; the normal level takes about 2.5 minutes.
- [03](./issues/03-document-when-each-level-runs.md): the levels are described in one place, [Check levels](../../conventions/implementer.md#check-levels).

## Issue order

| Ticket                                                                                        | Blocked by | Status   |
| --------------------------------------------------------------------------------------------- | ---------- | -------- |
| [04: Record check and test file timings](./issues/04-record-check-and-test-file-timings.md)   | None       | resolved |
| [01: Name app tests and guard their names](./issues/01-name-app-tests-and-guard-them.md)      | 04         | resolved |
| [02: Add the quick and normal check levels](./issues/02-add-quick-and-normal-check-levels.md) | 01         | resolved |
| [03: Document when each check level runs](./issues/03-document-when-each-level-runs.md)       | 02         | resolved |
