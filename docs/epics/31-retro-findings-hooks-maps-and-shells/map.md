# 31: Retro findings: hook processes, map conflicts, check overlap and shells — issue map

## Decisions-so-far

- The [spec](./spec.md) defines the scope.
- 08 waits for 03, and 11 for 07 and 08, for the reasons in the spec. The other tickets can run in any order. 01, 02, 04 and 05 each edit a different paragraph of the conventions.
- 06 took over 26/07 on 2026-12-26, from the retro of epics 29 and 30.
- 07 to 12 were added on 2026-12-26 from the retro of epic 34.
- [03](./issues/03-queue-overlapping-full-checks.md): runs with the `test` check queue through `full-check.lock` in the git common directory (`takeTurn` in `scripts/check-runner.mjs`). A plain `npm test` does not queue.
- [06](./issues/06-finish-worktree-clean-on-windows.md): `worktree:clean` retries a held folder for 30 seconds and notes the branch in `worktree-clean/<name>` in the shared git folder, so a rerun can finish. Git's fsmonitor daemon was ruled out as the cause; the holder is still unknown.
- [07](./issues/07-check-markdown-links.md): `npm run links:check` is a fast check and a CI step; see the answer for what it reads.
- [08](./issues/08-run-an-implementers-full-check-in-the-foreground.md): implementers run the full check in the foreground. A foreground timeout moves a queued check to the background instead of killing it, so step 6 says how to wait for it.
- [11](./issues/11-end-docs-only-tickets-with-the-quick-check.md): a ticket whose whole diff is Markdown ends with the quick check; the rule is in Check levels of the implementer conventions.
- [01](./issues/01-document-that-hooks-lose-their-processes.md): a hook's processes die with it; see Agent shells in the development docs, and the reviewer's real-session check.
- [04](./issues/04-keep-the-coordinator-in-the-main-folder.md): the coordinator keeps its shell in the main folder; see Worktrees in the coordinator conventions.
- [05](./issues/05-stop-background-commands-before-reporting.md): implementers stop background commands too before reporting.
- [10](./issues/10-point-every-agent-to-the-safe-delete-rule.md): the safe-delete pointer is in Always, for every agent.
- [02](./issues/02-sync-map-statuses-from-their-files.md): after a map conflict, keep both sides' rows once each and run `npm run status -- --sync` (`syncMaps` in `scripts/epic-status.mjs`).
- [09](./issues/09-read-compared-positions-in-one-step.md): browser tests read compared boxes through `readBoxes` in `tests/support/read-boxes.ts`.
- [12](./issues/12-refuse-disable-comments-without-rule-names.md): `npm run disables:check` is a fast check and a CI step that refuses disable comments without rule names.

## Issue order

| Ticket                                                                                                                   | Blocked by | Status   |
| ------------------------------------------------------------------------------------------------------------------------ | ---------- | -------- |
| [01: Document that hooks lose their processes](./issues/01-document-that-hooks-lose-their-processes.md)                  | None       | resolved |
| [02: Sync map statuses from their files](./issues/02-sync-map-statuses-from-their-files.md)                              | None       | resolved |
| [03: Queue overlapping full checks](./issues/03-queue-overlapping-full-checks.md)                                        | None       | resolved |
| [04: Keep the coordinator in the main folder](./issues/04-keep-the-coordinator-in-the-main-folder.md)                    | None       | resolved |
| [05: Stop background commands before reporting](./issues/05-stop-background-commands-before-reporting.md)                | None       | resolved |
| [06: Make worktree:clean finish on Windows](./issues/06-finish-worktree-clean-on-windows.md)                             | None       | resolved |
| [07: Check Markdown links](./issues/07-check-markdown-links.md)                                                          | None       | resolved |
| [08: Run an implementer's full check in the foreground](./issues/08-run-an-implementers-full-check-in-the-foreground.md) | 03         | resolved |
| [09: Read compared positions in one step](./issues/09-read-compared-positions-in-one-step.md)                            | None       | resolved |
| [10: Point every agent to the safe-delete rule](./issues/10-point-every-agent-to-the-safe-delete-rule.md)                | None       | resolved |
| [11: End docs-only tickets with the quick check](./issues/11-end-docs-only-tickets-with-the-quick-check.md)              | 07, 08     | resolved |
| [12: Refuse disable comments without rule names](./issues/12-refuse-disable-comments-without-rule-names.md)              | None       | resolved |
