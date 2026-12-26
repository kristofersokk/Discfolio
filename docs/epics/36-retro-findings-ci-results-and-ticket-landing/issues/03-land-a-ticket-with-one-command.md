# 03: Land a ticket with one command

**Type:** implementation

**What to build:** `npm run ticket:land -- <worktree> [--next <name> <branch>]` merges a finished ticket into its integration branch, cleans its worktree and creates the next one. The coordinator typed this more than ten times in the run of epics 35, 33 and 26, and once missed a failed merge. See the [spec](../spec.md).

**Blocked by:** 02

**Status:** ready-for-agent

- [ ] The integration branch is fast-forwarded to the ticket's branch, whether or not a worktree has it checked out, and then `worktree:clean` runs.
- [ ] It finds the integration branch from the ticket's branch or takes it as an option, and refuses when that is unclear.
- [ ] When a fast-forward is not possible or the ticket's worktree has uncommitted files, nothing changes and the message says what to do.
- [ ] `--next` creates the worktree and branch at the integration branch's new tip. A failure at any step stops the rest with an error.
- [ ] The coordinator conventions name the command where they describe merging a ticket.
