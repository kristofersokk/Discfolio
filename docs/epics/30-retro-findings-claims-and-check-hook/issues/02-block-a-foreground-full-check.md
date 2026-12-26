# 02: Block a foreground full check

**Type:** implementation

**What to build:** A PreToolUse hook on Bash and PowerShell, beside the branch guard, denies `npm run check` with no level and no named checks when the call does not set `run_in_background`, with a message telling the agent to run it in the background. `check:quick`, `check:normal`, named checks and background full runs pass. Always points to the hook as the rule's enforcement. See the [spec](../spec.md).

**Blocked by:** None

**Status:** resolved

- [x] A foreground `npm run check` is denied with a message naming the background run.
- [x] A background `npm run check`, `check:quick`, `check:normal` and `npm run check -- <names>` are allowed.
- [x] The hook reads command text the same way as the branch guard, including chained and wrapped commands.
- [x] Tested against hook inputs, as `tests/branch-guard.test.ts` and `tests/hook-input.test.ts` do.
- [x] Always names the hook beside the background rule.

## Answer

`scripts/full-check-guard.mjs` is a second PreToolUse hook in the branch
guard's `Bash|PowerShell` settings entry. It splits the command with the branch
guard's `segments`, now exported, which also takes the shell's quote escape.
It denies `npm run check` (and `node scripts/check.mjs`) with no argument
unless the call sets `run_in_background`. It follows `bash -c`, `pwsh -Command`
and `cmd /c`, and ignores heredoc and here-string bodies. The background inputs
were recorded with Claude Code 2.1.358.

It reads text only, so it does not see a full check started through a variable,
`xargs`, `Start-Process`, a script file, a heredoc fed to a shell or a `$(...)`
inside quotes. These pass.
