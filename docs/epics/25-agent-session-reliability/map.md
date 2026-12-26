# 25: Agent session reliability — issue map

## Decisions-so-far

- The [spec](./spec.md) defines the scope.
- 01: the alert-mode flag lives in the shared git folder (`alertFlagPath` in `scripts/attention-signal.mjs`); see [issue 01](./issues/01-share-the-alert-mode-flag-across-worktrees.md).
- 02: every attention-signal hook run is logged to `alert-hook.log` beside the flag; see [issue 02](./issues/02-log-each-attention-signal-hook-run.md).
- 03: `npm run worktree:clean -- <name>` (`scripts/worktree-clean.mjs`); "merged" means ancestor of `main` or `integration/*`; Windows matches by command line only (see [issue 07](./issues/07-find-windows-processes-by-working-folder.md)); see [issue 03](./issues/03-clean-up-a-worktree-and-its-processes.md).
- 04: the status check also fails on an open ticket in a resolved epic with no Open follow-ups row; see [issue 04](./issues/04-fail-the-status-check-on-a-missing-follow-up-row.md).
- 05: agent shells and path forms are documented in `docs/development.md` (Agent shells); see [issue 05](./issues/05-document-the-agent-shells.md).
- 06: hook scripts are tested against fixtures in `tests/fixtures/hook-input/` (`tests/hook-input.test.ts`); three are documented-not-recorded, see [issue 08](./issues/08-record-hook-input-interactively.md); see [issue 06](./issues/06-test-hooks-against-recorded-hook-input.md).
- Review fixes: `worktree:clean` keeps an unmerged `integration/*` branch and a worktree with uncommitted files (`--discard` overrides), falls back to `rmSync` only on "Invalid argument", matches `/c/...` paths and never stops its own ancestors (dc35eb2); every attention-signal run logs a line, including the reset, on/off, the env opt-out and bad input, and the log is trimmed past twice its size (188551f); 03's Answer and criteria corrected for the demo case (07), the shared-flag reset filed as [issue 09](./issues/09-reset-alert-mode-only-for-the-chat-that-turned-it-on.md).
- 02 waits for 01 because both change `scripts/attention-signal.mjs`; 06 waits for 01 and 02 because its fixtures cover that hook. The others touch separate files.

- 10 was found after the epic merged: hook children die with the hook, so the signal starts through WMI ([ticket](./issues/10-keep-the-signal-window-alive-after-the-hook.md)).

## Issue order

| Ticket                                                                                                                          | Blocked by | Status       |
| ------------------------------------------------------------------------------------------------------------------------------- | ---------- | ------------ |
| [01: Share the alert-mode flag across worktrees](./issues/01-share-the-alert-mode-flag-across-worktrees.md)                     | None       | resolved     |
| [02: Log each attention-signal hook run](./issues/02-log-each-attention-signal-hook-run.md)                                     | 01         | resolved     |
| [03: Clean up a worktree and its processes](./issues/03-clean-up-a-worktree-and-its-processes.md)                               | None       | resolved     |
| [04: Fail the status check on a missing follow-up row](./issues/04-fail-the-status-check-on-a-missing-follow-up-row.md)         | None       | resolved     |
| [05: Document the agent shells](./issues/05-document-the-agent-shells.md)                                                       | None       | resolved     |
| [06: Test hooks against recorded hook input](./issues/06-test-hooks-against-recorded-hook-input.md)                             | 01, 02     | resolved     |
| [07: Find Windows processes by working folder in worktree:clean](./issues/07-find-windows-processes-by-working-folder.md)       | None       | needs-triage |
| [08: Record the remaining hook input in an interactive session](./issues/08-record-hook-input-interactively.md)                 | None       | needs-triage |
| [09: Reset alert mode only for the chat that turned it on](./issues/09-reset-alert-mode-only-for-the-chat-that-turned-it-on.md) | None       | needs-triage |
| [10: Keep the signal window alive after the hook exits](./issues/10-keep-the-signal-window-alive-after-the-hook.md)             | None       | resolved     |
| [11: Retry worktree removal on EPERM](./issues/11-retry-worktree-removal-on-eperm.md)                                           | None       | needs-triage |
