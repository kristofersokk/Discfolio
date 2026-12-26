# 28: Check levels

Status: resolved

## Problem Statement

`npm run check` takes about 16 minutes, so it can only run once per ticket in the background, and never while code is being written. Almost all of that time is the tests: in the last full run, `test` took about 15.5 minutes of the 16. The five fast checks (status, format, lint, typecheck, windowsHide) took about 4 seconds together. Of the 342 tests, 234 finished in under 2 seconds each, about 46 seconds in all. The other 85 took about 14.4 minutes, and they are the tests that start a browser, the app, a demo or a build. An agent that wants to know whether its code still passes has two options: wait 16 minutes, or run nothing beyond the test files it is changing.

## Solution

Split the checks into three levels, each one including the level below it:

| Level  | Command                | Runs                                                                | Time    |
| ------ | ---------------------- | ------------------------------------------------------------------- | ------- |
| quick  | `npm run check:quick`  | the five fast checks and the app-test guard                         | ~5 s    |
| normal | `npm run check:normal` | quick, the tests that are not app tests, `build`, `test:standalone` | 1–3 min |
| full   | `npm run check`        | everything, as in CI, including the app tests                       | ~16 min |

An **app test** is a test file that starts the real app, a demo, a browser or a build. App tests are named `*.app.test.ts` and run only in the full check. A new guard check, part of the quick level, keeps the names honest in both directions.

The levels run at different points:

- quick: while coding, as often as wanted, together with the test files being changed.
- normal: once per ticket, after merging the integration branch into the ticket branch. It replaces the full check there.
- full: once per epic before merging into `main`, and after a merge that combines separate tickets that touched the UI.

## User Stories

1. As an agent writing code, I want a check that finishes in about 5 seconds, so that I can run it after every change.
2. As an agent writing code, I want the quick check to cover format, lint, types, statuses and windowsHide, so that the usual mistakes surface before I finish a ticket.
3. As an agent finishing a ticket, I want a normal check that runs every test except the app tests in a few minutes, so that a ticket's checks no longer take 16 minutes.
4. As an agent finishing a ticket, I want the normal check to include `build` and `test:standalone`, so that a broken build is caught in the ticket that broke it.
5. As an agent, I want the quick and normal checks to run in the foreground, so that I do not have to wait for a background notification for a short run.
6. As an agent, I want the full check to stay exactly what CI runs, so that "epic done" still means "local checks pass".
7. As an agent, I want plain `npm run check` to keep meaning the full check, so that existing docs, habits and memory notes stay correct.
8. As an agent, I want each level to print one line per check and keep its logs in `.scratch/check-logs/`, so that I read failures the same way at every level.
9. As an agent, I want the quick level to skip nothing when I name checks, and the existing `npm run check -- <names>` form to keep working, so that I can still rerun one check.
10. As a developer, I want every test file that starts a browser, the app, a demo or a build to end in `.app.test.ts`, so that which tests are slow is visible from the file name.
11. As a developer, I want a check that fails when a test file starts a browser, the app, a demo or a build without the `.app` ending, so that a new slow test cannot slip into the normal level.
12. As a developer, I want the same check to fail when an `.app.test.ts` file starts none of them, so that a fast test cannot drop out of the per-ticket checks without anyone noticing.
13. As an agent, I want the normal check to warn when it takes longer than 5 minutes, so that an unmarked app test is noticed even if the guard misses it.
14. As an agent, I want `npm test` to keep running every test, so that CI and the full check do not change.
15. As an agent, I want the conventions to say which level to run when, so that every session uses the levels the same way.
16. As the user, I want ticket checks to stop taking a quarter of an hour, so that epics finish sooner and use less of my usage.

## Implementation Decisions

- The check runner keeps one list of checks and gains the idea of a level: quick, normal or full. Each level is the checks of the level below it plus its own. `npm run check` stays the full level; `check:quick` and `check:normal` select the other two. Naming checks on the command line keeps working as now.
- The full level keeps its current behaviour: fast checks first, and a failing fast check skips the slow ones. The normal level does the same with its own checks.
- The normal level's tests run every test file that does not end in `.app.test.ts`, with the same setup imports and concurrency as `npm test`. `npm test` keeps running all test files.
- When the normal level takes longer than 5 minutes, it prints a warning line that names the likely cause: an app test without the `.app` ending.
- The app-test guard is a new script and npm script beside the windowsHide check, built the same way: it reads every test file and its support helpers as text and reports each offending file with a reason. A test file counts as starting the app, a demo, a browser or a build when it uses Playwright, the browser test server, the demo app support helper, the demo script, or runs a build. Spawning a small script, git or node for a fast check does not count.
- Before renaming, the implementer times each test file to confirm the classification. About 22 test files start a browser or process today and only 13 end in `-browser`. The guard's list of starters follows what the timings show, and a file that spawns only small scripts stays a normal test.
- App test files are renamed to `*.app.test.ts`. A name that already ends in `-browser` keeps that part (for example `releases-list-browser.app.test.ts`).
- The conventions change with the levels: [Always](../../conventions/always.md) requires the background only for the full check and allows quick and normal in the foreground; [Workflow](../../conventions/implementer.md#check-levels) says which level runs when; [Code](../../conventions/code.md) defines an app test and its naming in the testing rules. The agent's memory notes about running checks are updated to match.

## Testing Decisions

- A good test here checks what a command decides and prints, through the exported functions, not how it is built.
- The check runner's level selection and ordering are tested through its exported functions, as `tests/check-runner.test.ts` already does for the fast-first order and skipping.
- The guard is tested with fixture files for both directions (an unmarked file that starts a browser, an `.app` file that starts nothing) and for a file that spawns only a small script, as `tests/windowshide-check.test.ts` does for its check.
- The 5-minute warning is tested with an injected duration, not by waiting.
- After the renames, one full `npm run check` confirms that every test still runs and the full level is unchanged, and one `npm run check:normal` records its real time in the ticket's Answer.

## Out of Scope

- Making the full check itself faster, such as running test files in parallel or sharing one app server across app tests. That is [epic 29](../29-faster-full-check/spec.md).
- Changing CI, which keeps running the full set.
- Changing what any test checks.

## Further Notes

- Agreed in a grilling session on 2026-12-26, from the timings of the last full run in `.scratch/check-logs/`.
- "App test" is a development term, so it goes in the code conventions, not in the glossary, which holds music-collection terms.
