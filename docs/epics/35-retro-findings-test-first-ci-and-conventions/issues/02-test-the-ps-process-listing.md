# 02: Test the ps process listing

**Type:** implementation

**What to build:** The process listing for Linux and macOS is tested on every platform. The `ps` branch of `listProcesses` in `scripts/processes.mjs` was rewritten in epic 31 to read start times, and has never run: it was built on Windows. `worktree:clean` uses it to choose which processes to stop. See the [spec](../spec.md).

**Blocked by:** None

**Status:** ready-for-agent

- [ ] An exported function turns `ps` output into the process list, and `listProcesses` uses it.
- [ ] It is tested with recorded output from Linux and macOS, including one-digit days, command lines with spaces and a line it cannot read. The Answer says where each recording came from, and names one that was written from documentation instead.
- [ ] A start time that cannot be read is left undefined instead of `NaN`, and the test that identifies a demo treats it as not a match.
- [ ] [Landing an epic](../../../conventions/coordinator.md#landing-an-epic) says that the message reporting a landed epic asks the user to push `main`, and names anything that only CI can test.
