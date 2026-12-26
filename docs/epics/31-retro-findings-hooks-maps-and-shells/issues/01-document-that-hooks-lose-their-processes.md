# 01: Document that hooks lose their processes

**Type:** implementation

**What to build:** An agent writing a hook learns that Claude Code kills every process the hook started when it exits, and how to start one that must outlive it. The Agent shells section of the development docs gains the paragraph, pointing to how `scripts/attention-signal.mjs` starts its window through WMI (25/10). The [reviewer conventions](../../../conventions/reviewer.md) gain: a hook that starts a process is tried once in a real session, and the trial is recorded in the ticket's answer. See the [spec](../spec.md).

**Blocked by:** None

**Status:** resolved

- [x] The development docs say a hook's processes die with it, including detached ones, and point to the WMI launch.
- [x] The reviewer conventions ask for a real-session trial of any hook that starts a process.

## Answer

Agent shells in the development docs says a hook's processes die with it and points to the WMI launch; the reviewer conventions ask for a real-session trial of a hook that starts a process.
