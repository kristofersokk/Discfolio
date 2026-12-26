# 35: Retro findings: test-first proof, CI and shorter conventions — issue map

## Decisions-so-far

- The [spec](./spec.md) defines the scope.
- The tickets can run in any order. 01, 03, 05 and 06 are small docs tickets, so one subagent can do them together, as 06 asks.
- [01](./issues/01-show-that-new-tests-failed-first.md): a code ticket's Answer names the tests seen failing and their failure; docs-only tickets and changes to tests alone are exempt.
- [02](./issues/02-test-the-ps-process-listing.md): `parsePsOutput` is tested with recorded Linux output and macOS output written from Apple's source; `ps` gets `-ww`, and a line with an unreadable start time never matches by command line.
- [03](./issues/03-review-scripts-that-can-do-damage.md): the reviewer tries scripts that stop processes or delete files against damaging cases, as a review check, not a lint rule.
- [04](./issues/04-run-the-full-check-in-ci.md): CI runs `npm run check` and uploads the check logs on failure, so the runner's list is the only list of checks; its first run on GitHub is still to come.
- [05](./issues/05-shorten-the-full-check-step.md): the queued-check case of step 6 is now a bullet in Check levels; the behavior is unchanged.
- [06](./issues/06-give-small-docs-tickets-to-one-subagent.md): an epic's small, unblocked docs-only tickets go to one subagent on one branch.
- 07 and 08 come from the epic's review and wait for triage. They do not block the epic.

## Issue order

| Ticket                                                                                                | Blocked by | Status       |
| ----------------------------------------------------------------------------------------------------- | ---------- | ------------ |
| [01: Show that new tests failed first](./issues/01-show-that-new-tests-failed-first.md)               | None       | resolved     |
| [02: Test the ps process listing](./issues/02-test-the-ps-process-listing.md)                         | None       | resolved     |
| [03: Review scripts that can do damage](./issues/03-review-scripts-that-can-do-damage.md)             | None       | resolved     |
| [04: Run the full check in CI](./issues/04-run-the-full-check-in-ci.md)                               | None       | resolved     |
| [05: Shorten the full check step](./issues/05-shorten-the-full-check-step.md)                         | None       | resolved     |
| [06: Give small docs tickets to one subagent](./issues/06-give-small-docs-tickets-to-one-subagent.md) | None       | resolved     |
| [07: Match worktree folders exactly in worktree:clean](./issues/07-match-worktree-folders-exactly.md) | None       | needs-triage |
| [08: Name the failing tests of a review fix](./issues/08-name-failing-tests-of-a-review-fix.md)       | None       | needs-triage |
