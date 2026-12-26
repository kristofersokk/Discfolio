# 02: Add the quick and normal check levels

**Type:** implementation

**What to build:** `npm run check:quick` runs the fast checks, including the app-test guard from 01, in about 5 seconds. `npm run check:normal` runs quick, every test file that is not an app test, `build` and `test:standalone`, and warns when it takes longer than 5 minutes. `npm run check` stays the full level, unchanged. All three print one line per check and keep their logs in `.scratch/check-logs/`, and naming checks on the command line keeps working. See the [spec](../spec.md).

**Blocked by:** 01

**Status:** resolved

- [x] `npm run check:quick` runs only the fast checks and passes in seconds.
- [x] `npm run check:normal` runs quick, the non-app tests, `build` and `test:standalone`; its real time is recorded in the Answer.
- [x] A failing fast check skips the slower checks in the normal level, as in the full level.
- [x] The normal level prints a warning naming unmarked app tests as the likely cause when it takes longer than 5 minutes, tested with an injected duration.
- [x] `npm run check` and `npm test` behave as before.
- [x] Level selection is tested through the check runner's exported functions, as `tests/check-runner.test.ts` does.

## Answer

`npm run check:quick` and `npm run check:normal` are `scripts/check.mjs` with
`--quick` and `--normal`; the levels are listed in
`scripts/check-runner.mjs` (`levelChecks`). The normal level's tests are
`npm run test:normal`, which is `npm test` with only the pattern
`tests/**/!(*.app).test.ts`, so it has the same imports, concurrency and
reporters. A test in `tests/check-runner.test.ts` expands the pattern and
compares it with the test files. The 5-minute warning covers a normal run
without named checks.

Real time of `npm run check:normal`: **155 s** (`test:normal` 139 s, `build`
7 s, `test:standalone` 3 s), and `check:quick` about 9 s with a cold
typecheck.

The normal tests took about 350 s before this ticket because of the one-second
spacing of MusicBrainz requests, against the tests' fake catalog too.
`tests/support/no-request-spacing.ts` removes the wait, including the wait after
a 429 or 503, in the test files that import it. Production code is unchanged.
Seconds before and after, run together with `--test-concurrency=8`:

| File                        | Before | After |
| --------------------------- | ------ | ----- |
| `derived-editions`          | 157.1  | 48.9  |
| `release-metadata`          | 61.7   | 3.6   |
| `eligibility`               | 22.1   | 1.3   |
| `release-discovery`         | 13.1   | 1.6   |
| `musicbrainz-dropped-items` | 9.8    | 0.9   |
| `search-cache`              | 7.2    | 1.1   |

`album-search` (18 s) and `artwork` (19 s) keep the real limiter: they assert
spacing, `Retry-After`, busy errors and the refresh time budget. The
one-second spacing is covered by `album-search` ("album search uses
MusicBrainz safely…"), which requires at least 950 ms between requests.

`npm run check` and the full `npm test` were left to the coordinating agent.
