# 25: Agent session reliability — issue map

## Decisions-so-far

- The [spec](./spec.md) defines the scope.
- 01: the alert-mode flag lives in the shared git folder (`alertFlagPath` in `scripts/attention-signal.mjs`); see [issue 01](./issues/01-share-the-alert-mode-flag-across-worktrees.md).
- 02: every attention-signal hook run is logged to `alert-hook.log` beside the flag; see [issue 02](./issues/02-log-each-attention-signal-hook-run.md).
- 02 waits for 01 because both change `scripts/attention-signal.mjs`; 06 waits for 01 and 02 because its fixtures cover that hook. The others touch separate files.

## Issue order

| Ticket                                                                                                                  | Blocked by | Status          |
| ----------------------------------------------------------------------------------------------------------------------- | ---------- | --------------- |
| [01: Share the alert-mode flag across worktrees](./issues/01-share-the-alert-mode-flag-across-worktrees.md)             | None       | resolved        |
| [02: Log each attention-signal hook run](./issues/02-log-each-attention-signal-hook-run.md)                             | 01         | resolved        |
| [03: Clean up a worktree and its processes](./issues/03-clean-up-a-worktree-and-its-processes.md)                       | None       | ready-for-agent |
| [04: Fail the status check on a missing follow-up row](./issues/04-fail-the-status-check-on-a-missing-follow-up-row.md) | None       | ready-for-agent |
| [05: Document the agent shells](./issues/05-document-the-agent-shells.md)                                               | None       | ready-for-agent |
| [06: Test hooks against recorded hook input](./issues/06-test-hooks-against-recorded-hook-input.md)                     | 01, 02     | ready-for-agent |
