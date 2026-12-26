# 36: Retro findings: CI results, ticket landing and commit subjects — issue map

## Decisions-so-far

- The [spec](./spec.md) defines the scope.
- 02 waits for 01 because both change `scripts/worktree-clean.mjs`, and 03 runs the command 02 makes safe. The rest can run in any order.
- [01](./issues/01-match-worktree-folders-exactly.md): A command line matches only where a path starts, and a working folder only as a whole path
- [02](./issues/02-keep-a-worktree-with-an-unmerged-branch.md): worktree:clean refuses an unmerged branch, or an unmerged commit without a branch, before it stops anything; --discard removes the worktree and keeps the branch
- [03](./issues/03-land-a-ticket-with-one-command.md): `npm run ticket:land` checks everything before it changes anything; `--into` names the integration branch when `ticket/NN-MM` does not settle it
- [04](./issues/04-report-ci-results-to-agents.md): CI annotates each failing test, at most 10 in all, and `npm run ci:status` waits for the pushed commit's run through the public API; annotations on a real failed run are still to be seen
- [05](./issues/05-run-tests-on-linux.md): Git in WSL checks the worktree's files out into a folder in /tmp, as CI does, and the run takes the full check's turn; Node.js and Chromium stay in ~/.cache/discfolio-linux-tests
- [06](./issues/06-check-commit-subjects.md): A `commit-msg` hook asks for the number of one changed epic, skips merges by `MERGE_HEAD`, and reads the subject inside `fixup!` and `Revert "…"`; lists such as `28, 30: ` and `21-22, 24: ` are accepted by the user's decision on 2026-12-27
- [07](./issues/07-make-the-tdd-skill-optional.md): Step 3 leaves the tdd skill optional; a review fix's report names the tests seen failing
- [08](./issues/08-start-only-one-demo-at-a-time.md): A demo creates its record with `wx` before anything else; an incomplete record counts as a starting demo for 10 seconds, and a stale one is removed under a lock
- [09](./issues/09-keep-the-epic-map-formatted-and-free-of-cycles.md): Closing a ticket formats the epic map after removing its follow-up row, and `--blocked-by` and `--add-epic` refuse blockers that lead back to the epic, naming the cycle.
- [10](./issues/10-close-the-likely-gaps-of-the-branch-guard.md): The branch guard blocks a bare `--`, `-bfoo`, `--git-dir` and a switch after `cd -` or `popd` back to the main folder, and allows `git switch -h`; the less likely forms stay open on purpose.
- [11](./issues/11-check-that-dependencies-match-the-lockfile.md): The commit hook compares package versions in the two lockfiles, and allows any optional package to be missing

## Issue order

| Ticket                                                                                                                      | Blocked by | Status       |
| --------------------------------------------------------------------------------------------------------------------------- | ---------- | ------------ |
| [01: Match worktree folders exactly in worktree:clean](./issues/01-match-worktree-folders-exactly.md)                       | None       | resolved     |
| [02: Keep a worktree with an unmerged branch](./issues/02-keep-a-worktree-with-an-unmerged-branch.md)                       | 01         | resolved     |
| [03: Land a ticket with one command](./issues/03-land-a-ticket-with-one-command.md)                                         | 02         | resolved     |
| [04: Report CI results to agents](./issues/04-report-ci-results-to-agents.md)                                               | None       | resolved     |
| [05: Run tests on Linux from Windows](./issues/05-run-tests-on-linux.md)                                                    | None       | resolved     |
| [06: Check commit subjects](./issues/06-check-commit-subjects.md)                                                           | None       | resolved     |
| [07: Make the tdd skill optional and name the failing tests of a review fix](./issues/07-make-the-tdd-skill-optional.md)    | None       | resolved     |
| [08: Start only one demo at a time](./issues/08-start-only-one-demo-at-a-time.md)                                           | None       | resolved     |
| [09: Keep the epic map formatted and free of blocker cycles](./issues/09-keep-the-epic-map-formatted-and-free-of-cycles.md) | None       | resolved     |
| [10: Close the likely gaps of the branch guard](./issues/10-close-the-likely-gaps-of-the-branch-guard.md)                   | None       | resolved     |
| [11: Check that dependencies match the lockfile](./issues/11-check-that-dependencies-match-the-lockfile.md)                 | None       | resolved     |
| [12: Keep a ticket worktree that has no commits yet](./issues/12-keep-a-ticket-worktree-without-commits.md)                 | None       | needs-triage |
