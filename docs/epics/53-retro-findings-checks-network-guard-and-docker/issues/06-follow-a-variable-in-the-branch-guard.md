# 06: Follow a variable in the branch guard

**Type:** implementation

**What to build:** `scripts/branch-guard.mjs` refuses a command of the main session that leaves its shell in a worktree through a variable set in the same command, such as `W=.claude/worktrees/42-07; cd $W && npm run status`. Today it allows every `cd` to a variable, as a folder it cannot tell. See the [spec](../spec.md).

**Blocked by:** None

**Status:** ready-for-agent

- [ ] The guard puts in the value of a variable that an earlier part of the same command set to plain text, in `$W`, `${W}`, `"$W"` and `"$W/docs"`, for Bash and PowerShell. The last value before the `cd` counts.
- [ ] A subshell, as in `W=…; (cd "$W" && …)`, is still allowed, and so is a variable whose value the guard cannot tell, such as one from `$(…)`, a loop or the environment.
- [ ] The command of 2027-01-01 above is a test that fails first, and the recorded hook inputs still give the same results.
- [ ] [Worktrees](../../../conventions/coordinator.md#worktrees) describes what the guard still cannot tell.
