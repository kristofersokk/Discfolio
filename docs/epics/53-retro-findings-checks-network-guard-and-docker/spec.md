# 53: Retro findings: checks, network guard and Docker

Status: ready-for-agent

## Problem Statement

The retro of the run that built epics 41 to 46 on 2027-01-01 read the logs of the session and its 36 subagents, timed the tests, and found these gaps:

- **Nobody noticed that the Docker image could not start.** The start script imports two packages that the built app lacked. Neither CI nor the local check builds the image; [46/06](../46-catalog-and-artwork-follow-ups/issues/06-build-only-what-the-app-needs.md) found it by accident.
- **Tests can reach the real internet.** `tests/derived-editions.test.ts` asked coverartarchive.org for covers 143 times per run, against [Testing](../../conventions/code.md#testing). Nothing stops the next test that forgets an address. Without those requests the file took 21 seconds instead of 104.
- **The full check takes 4 to 5 minutes**, not about 2 as [Always](../../conventions/always.md) says. After about 180 seconds a subagent's command moves to the background, and it has to wait with further calls: 273 of them in this run, together more than 6 hours, part of it in the queue behind each other.
- **A docs-only commit on `main` forces a new full check.** Two epics had to repeat theirs because of glossary entries.
- **The worst bugs were found because the prompt asked for them.** Reviews found lost, swapped or wrongly deleted data with two tabs, overlapping requests and unreadable answers. [Reviewer](../../conventions/reviewer.md) names none of these.
- **The branch guard lets `cd $W` through.** The coordinator's shell then stood in a worktree for hours, which could not be removed.
- **Large source files cost the most reading.** Tool results over 15,000 characters were more than half of all that the agents read. After [epic 45](../45-split-the-largest-source-files/spec.md), `src/app/artists/[id]/discography.tsx` is among the files that cost most, with 940 lines.

## Solution

- CI builds the Docker image, starts it and opens the start page.
- No test can reach an outside address by accident.
- The full check ends within a subagent's foreground command again.
- After docs-only commits on `main`, the quick check is enough.
- The reviewer looks for overlapping changes, outdated pages and unreadable answers in every epic that loads or saves.
- The branch guard follows a variable that the same command sets.
- The Artist page's discography is split along its parts.

## User Stories

1. As someone who hosts Discfolio, I want the Docker image to be tried with every push, so that an update starts.
2. As a developer, I want a test that reaches the internet to fail, so that tests stay fast and do not depend on other services.
3. As an implementer, I want the full check to end in one command, so that I do not wait with many calls.
4. As the user, I want to add a glossary entry on `main` without delaying an epic.
5. As the user, I want every review to look for the mistakes that lose data.
6. As a coordinator, I want to be stopped before my shell leaves the main folder.
7. As an agent, I want each part of the Artist page in a file of its own, so that I read only what my ticket is about.

## Implementation Decisions

- 01: The job runs beside the existing one in CI. The local check stays without Docker, because `test:standalone` starts a copy of the built app laid out as the Dockerfile does it.
- 02: The guard is in the setup that every test process loads, not in each test.
- 03: Both causes are dealt with: too few files at once, and one file that is too long.
- 04 and 05 change only conventions.
- 06: The guard still allows a folder that it cannot tell.
- 07: As in epic 45, nothing changes for the user, and a part has a small interface of its own.

## Testing Decisions

- 02 and 06 are tested through their scripts, as the existing tests of `scripts/` and the hooks do.
- 03 and 07 keep every assertion of the existing tests.
- Only CI can test 01, so its Answer says what was tried locally and that CI has not run yet.

## Out of Scope

- Building the Docker image in the local check.
- Splitting `src/app/globals.css`, the demo's fixtures and other test files than `tests/browser.app.test.ts`.

## Further Notes

- Written from the retro on 2027-01-02 with the user's approval of all seven findings.
