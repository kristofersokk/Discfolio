# 03: Land a ticket with one command

**Type:** implementation

**What to build:** `npm run ticket:land -- <worktree> [--next <name> <branch>]` merges a finished ticket into its integration branch, cleans its worktree and creates the next one. The coordinator typed this more than ten times in the run of epics 35, 33 and 26, and once missed a failed merge. See the [spec](../spec.md).

**Blocked by:** 02

**Status:** resolved

- [x] The integration branch is fast-forwarded to the ticket's branch, whether or not a worktree has it checked out, and then `worktree:clean` runs.
- [x] It finds the integration branch from the ticket's branch or takes it as an option, and refuses when that is unclear.
- [x] When a fast-forward is not possible or the ticket's worktree has uncommitted files, nothing changes and the message says what to do.
- [x] `--next` creates the worktree and branch at the integration branch's new tip. A failure at any step stops the rest with an error.
- [x] The coordinator conventions name the command where they describe merging a ticket.

## Answer

`scripts/ticket-land.mjs` checks everything it can before it changes anything: the worktree, its uncommitted files, the integration branch, whether a fast-forward is possible, and that the next worktree and branch do not exist yet. The integration branch of `ticket/NN-MM` is the only `integration/NN-*`; otherwise `--into <branch>` names it, and only a local `integration/*` branch is accepted, because `worktree:clean` counts no other as merged.

An integration branch that a worktree has checked out is moved with `git merge --ff-only` there, so its files follow; otherwise with `git fetch . <ticket>:<integration>`, which refuses to drop commits. When the cleanup or the next worktree fails after the fast-forward, the message gives the command that finishes the rest. Running the same command again works while Git still lists the ticket's worktree, even when the integration branch has moved on since.

Reading the worktree list and finding the main folder moved into functions of `scripts/worktree-clean.mjs` that both commands use.

Tests seen failing in `tests/ticket-land.test.ts`, against a first version that only forced the branch and cleaned: 13 of its 14. The checked-out integration branch was refused by Git ("cannot force update the branch"); the unclear integration branch and the unlisted worktree were not rejected; with uncommitted files the integration branch had already moved; and the next worktree was not there.
