# 29: Faster full check

Status: resolved

## Problem Statement

The full `npm run check` takes about 16 minutes, almost all of it `npm test` (931 s for 342 tests in the last full run). Test files run one at a time, and every app test file starts its own `next dev` server, which compiles the app again for that file. Epic 28 moves the full check to once per epic, but it still delays every epic's end and every check after a merge that combines UI tickets. Separately, the extra Next build folders (`.next-demo`, `.next-test`, `.next-gallery`, `.next-prod`) clutter the project root, and more would follow if each test kept its own.

## Solution

The full check finishes in under 5 minutes on the user's machine. `npm test` builds the app once into a shared test build, and app tests run against it with a production server each, instead of compiling the app per file. Test files then run in parallel, up to half the cores and at most six by default. Every Next build other than `.next` lives under one `.builds/` folder.

## User Stories

1. As an agent finishing an epic, I want the full check to finish in under 5 minutes, so that an epic's end is not held up for a quarter of an hour.
2. As the user, I want full checks to use less time and usage, so that epics finish sooner.
3. As a developer, I want the app compiled once per `npm test` run, so that app test files stop paying for a compile each.
4. As a developer, I want app tests to run against a production build, so that they test what users run.
5. As a developer, I want the test build rebuilt on every `npm test` run, so that a stale build can never let a test pass.
6. As a developer, I want the tests that need dev mode (the component gallery and demo mode) to keep running on `next dev`, so that dev-only features stay tested.
7. As a developer, I want test files to run in parallel, so that the remaining time overlaps.
8. As a developer, I want each test process to get its own config directory, so that parallel files never share a database.
9. As the user, I want parallel tests limited to half the cores and at most six by default, so that `npm run dev`, a demo or another worktree's check still has room.
10. As an agent, I want to change the limit with an environment variable, so that I can run tests one at a time to debug or use more cores when nothing else runs.
11. As an agent running the normal check level, I want it to skip the test build, so that it stays at a few minutes.
12. As an agent, I want CI to keep running the same `npm test`, so that local and CI results agree.
13. As the user, I want every extra Next build under one `.builds/` folder, so that the project root holds only `.next`.
14. As a developer, I want `.gitignore` and the isolated type check to cover `.builds/` with one pattern each, so that a new build name needs no new lines.
15. As the user, I want the old root `.next-*` folders removed, and told how to remove them in my main folder, so that no stale copies are left.

## Implementation Decisions

- Build folders:
    - `DISCFOLIO_NEXT_DIST_DIR` takes a build name (lowercase letters and hyphens), and `next.config.ts` sets the build folder to `.builds/<name>`. Next accepts any build folder inside the project outside `public/` and `static/`.
    - `.next` stays where it is for `npm run dev`, `npm run build` and the standalone check.
    - `.gitignore` and `tsconfig.isolated.json` each cover `.builds/` with one pattern. The development docs name `.builds/`.
- Test build:
    - `npm test` builds `.builds/test` once with `next build` in a Node test global setup, before any test file starts, on every run with no staleness check.
    - App tests start a production server on that build, each with its own port, config directory and mock catalog and artwork URLs. Those settings are read at runtime; a setting read at build time is the same for every file, so the implementer checks that no per-file setting is fixed by the build.
    - The component gallery test's production check (no gallery in a production build) uses the shared test build instead of its own `.next-prod` build.
    - Tests that need dev mode, the component gallery browser test and the tests that start demo mode, keep running `next dev`, each with its own build name, so that they can run in parallel.
    - The normal check level (epic 28) runs its tests without the global setup.
    - Losing React's dev-only warnings in app tests is accepted: the standalone check and `build` cover the production path.
- Parallel test files:
    - `npm test` runs test files in parallel, up to half the available cores by default (at least 1, at most 6: on 16 cores, 8 and 12 files at once were no faster than 6, see the [03 Answer](issues/03-run-test-files-in-parallel.md#answer)). `DISCFOLIO_TEST_CONCURRENCY` overrides it. The normal level uses the same limit.
    - Each test process creates its own temporary config directory, instead of inheriting one from the runner.
- Not done: one app server shared by all app tests. It would make every file share one database and one set of mock catalog URLs.

## Testing Decisions

- A good test here checks what a command decides and what a test run sees, not how it is built.
- The build-name rule is tested through the Next config: a name maps to `.builds/<name>`, and a path or an unsafe name is refused.
- The concurrency default and override are tested through an exported function with injected core counts and environment, as `tests/check-runner.test.ts` does for the check runner.
- Per-process config directories are tested by two test processes reporting different directories.
- The existing app tests are the test of the test build: every one still passes against it. Prior art: the browser test server and demo app helper tests.
- 02 and 03 record `npm test`'s time in their Answers, against epic 28's baseline. The epic is done when one full `npm run check` passes in under 5 minutes. If epic 28's per-file timings show that cannot be reached, 02 reports why before it is built and the target is revisited with the user.

## Out of Scope

- Sharing one app server across app tests.
- Changing what any test checks, or CI's workflow.
- Moving `.next`, which `npm run dev` and `npm run build` use.

## Further Notes

- Split out of [epic 28](../28-check-levels/spec.md) on 2026-12-26 and decided in a grilling session the same day (see the triage notes below). Blocked by epic 28, which names app tests `*.app.test.ts`, adds the normal level and records per-file timings in 28/04.
- Epic 28's file renames come first, so the tickets refer to tests by role, not by file name.

## Comments

> _This was generated by AI during triage._

### 2026-12-26: Triage Notes

Status stays `needs-info` until epic 28 is resolved; its 28/04 per-file timings answer how much each candidate saves and give the baseline for question 3.

**What we've established so far:**

- Nothing in place already: `npm test` runs one file at a time (`--test-concurrency=1`), and no app server is shared between tests. No earlier request like this was rejected.
- The last full run took 931 s for 342 tests; about 15 test files start a browser, a demo or a build.
- Question 1, state the tests share:
    - Every browser test starts its own `next dev` server through the browser test server script, and all of them build into the same `.next-test` directory. Two dev servers cannot share it, so this is the main blocker to parallel runs, and probably the main cost, since each file pays for a dev compile.
    - Not shared: ports are chosen at random, each demo app gets its own `.scratch` directory and config directory, and tests that point `DISCFOLIO_CONFIG_DIR` elsewhere do so in their own test process.
    - Not yet checked: whether the build and standalone tests write to a shared `.next` output.
- A third candidate for question 2: build the app once and give each app test a `next start` server with its own config directory, instead of a `next dev` compile per file. It removes the repeated compiles and the shared dev build directory at once.

**What we still need from you:**

- Question 2: which candidate first, judged against the 28/04 timings: parallel test files, one shared app server, or one build with a `next start` server per app test.
- Question 3: the full-check time that counts as done.

### 2026-12-26: Questions answered

Answered in the grilling session the same day and written into the spec above: one shared test build with a production server per app test, then parallel test files; done is a full check under 5 minutes. Moved to `ready-for-agent`.
