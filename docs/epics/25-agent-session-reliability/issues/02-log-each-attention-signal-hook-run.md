# 02: Log each attention-signal hook run

**Type:** implementation

**What to build:** Each run of `scripts/attention-signal.mjs` appends one line (time, event, flag found, reason or none) to a log beside the shared flag, keeping the last few hundred lines. Point to the log in the conventions' alert-mode section as the first place to look when an alert is missing.

**Blocked by:** 01

**Status:** ready-for-agent

- [ ] A run with alert mode off and one with it on each write a line; the log is trimmed; tested as a module.
- [ ] The conventions point to the log.
