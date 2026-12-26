# 34: Retro findings: one check per ticket and conventions by agent — issue map

## Decisions-so-far

- The [spec](./spec.md) defines the scope.
- 02 waits for 01, so that the check rules are settled before they move. 04 waits for 01 because both change the check runner. 03 and 05 can run at any time.
- 06 was added on 2026-12-26 from the triage of 30/07. It waits for 02, which moves the rule it changes.
- [01](./issues/01-run-the-full-check-on-every-ticket.md): the levels are quick and full. The branch guard reads past prefixes and into nested shells with `withoutPrefixes` and `nestedCommand` from `scripts/shell-commands.mjs`.
- [02](./issues/02-split-the-conventions-by-agent.md): each agent role has its own conventions file, listed in the [index](../../conventions.md). Commit subjects are in Always, `windowsHide` in Code, and the status and epic map rules in the issue tracker.
- [06](./issues/06-run-the-quick-check-on-merge-commits.md): merges without conflicts run the quick check through `.githooks/pre-merge-commit`, which calls `pre-commit`.
- [04](./issues/04-print-short-extracts-of-failing-checks.md): a failed check prints at most 20 lines of 200 characters, made by `failureExtract` in `scripts/check-runner.mjs`, with failing tests' names first.
- [03](./issues/03-refuse-unexplained-timed-waits.md): app tests may not use timed waits without a reason (`discfolio/no-timed-waits`), and wait for their servers with `waitForServer` in `tests/support/`.
- [05](./issues/05-say-how-to-write-a-safe-delete.md): [Agent shells](../../development.md#agent-shells) says how to write a delete that the safety check accepts, and step 8 of the implementer conventions points to it.
- 07, 08 and 09 come from the epic's review and wait for triage. They do not block the epic.

## Issue order

| Ticket                                                                                                                | Blocked by | Status       |
| --------------------------------------------------------------------------------------------------------------------- | ---------- | ------------ |
| [01: Run the full check on every ticket](./issues/01-run-the-full-check-on-every-ticket.md)                           | None       | resolved     |
| [02: Split the conventions by agent](./issues/02-split-the-conventions-by-agent.md)                                   | 01         | resolved     |
| [03: Refuse unexplained timed waits in app tests](./issues/03-refuse-unexplained-timed-waits.md)                      | None       | resolved     |
| [04: Print short extracts of failing checks](./issues/04-print-short-extracts-of-failing-checks.md)                   | 01         | resolved     |
| [05: Say how to write a safe delete](./issues/05-say-how-to-write-a-safe-delete.md)                                   | None       | resolved     |
| [06: Run the quick check on merge commits](./issues/06-run-the-quick-check-on-merge-commits.md)                       | 02         | resolved     |
| [07: Tell a file restore from a bare double dash](./issues/07-tell-a-file-restore-from-a-bare-double-dash.md)         | None       | needs-triage |
| [08: Close the older gaps of the branch guard](./issues/08-close-the-older-gaps-of-the-branch-guard.md)               | None       | needs-triage |
| [09: Check that installed dependencies match the lockfile](./issues/09-check-that-dependencies-match-the-lockfile.md) | None       | needs-triage |
