# 05: Wait for a check with one command

**Type:** implementation

**What to build:** A command that waits for a check or test run that was moved to the background and prints only its result, in place of the polling loop in [Check levels](../../../conventions/implementer.md#check-levels). See the [spec](../spec.md).

**Blocked by:** None

**Status:** ready-for-agent

- [ ] The command waits for the run of the current worktree, whether it is queued or running. It covers `npm run check`, `npm test`, `npm run test:files` and `npm run test:linux`.
- [ ] It ends with the result: passed, or failed with the names of what failed and where the log is. Its exit code tells passed, failed and still running apart.
- [ ] It returns before the limit of about 180 seconds on a subagent's foreground command. When the run has not finished, it says in one line whether the run is queued or running and that the command can be run again.
- [ ] A run that was killed is reported as broken off, not waited for. The result of an earlier run is never reported as that of the current one.
- [ ] [Check levels](../../../conventions/implementer.md#check-levels) names the command in place of the loop and its `grep` patterns.
