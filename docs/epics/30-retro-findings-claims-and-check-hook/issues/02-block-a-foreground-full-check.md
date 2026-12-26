# 02: Block a foreground full check

**Type:** implementation

**What to build:** A PreToolUse hook on Bash and PowerShell, beside the branch guard, denies `npm run check` with no level and no named checks when the call does not set `run_in_background`, with a message telling the agent to run it in the background. `check:quick`, `check:normal`, named checks and background full runs pass. Always points to the hook as the rule's enforcement. See the [spec](../spec.md).

**Blocked by:** None

**Status:** ready-for-agent

- [ ] A foreground `npm run check` is denied with a message naming the background run.
- [ ] A background `npm run check`, `check:quick`, `check:normal` and `npm run check -- <names>` are allowed.
- [ ] The hook reads command text the same way as the branch guard, including chained and wrapped commands.
- [ ] Tested against hook inputs, as `tests/branch-guard.test.ts` and `tests/hook-input.test.ts` do.
- [ ] Always names the hook beside the background rule.
