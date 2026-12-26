# 36: Retro findings: CI results, ticket landing and commit subjects — issue map

## Decisions-so-far

- The [spec](./spec.md) defines the scope.
- 02 waits for 01 because both change `scripts/worktree-clean.mjs`, and 03 runs the command 02 makes safe. The rest can run in any order.

## Issue order

| Ticket                                                                                                | Blocked by | Status          |
| ----------------------------------------------------------------------------------------------------- | ---------- | --------------- |
| [01: Match worktree folders exactly in worktree:clean](./issues/01-match-worktree-folders-exactly.md) | None       | ready-for-agent |
| [02: Keep a worktree with an unmerged branch](./issues/02-keep-a-worktree-with-an-unmerged-branch.md) | 01         | ready-for-agent |
| [03: Land a ticket with one command](./issues/03-land-a-ticket-with-one-command.md)                   | 02         | ready-for-agent |
| [04: Report CI results to agents](./issues/04-report-ci-results-to-agents.md)                         | None       | ready-for-agent |
| [05: Run tests on Linux from Windows](./issues/05-run-tests-on-linux.md)                              | None       | ready-for-agent |
| [06: Check commit subjects](./issues/06-check-commit-subjects.md)                                     | None       | ready-for-agent |
| [07: Make the tdd skill optional](./issues/07-make-the-tdd-skill-optional.md)                         | None       | ready-for-agent |
