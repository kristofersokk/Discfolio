# 02: Log each attention-signal hook run

**Type:** implementation

**What to build:** Each run of `scripts/attention-signal.mjs` appends one line (time, event, flag found, reason or none) to a log beside the shared flag, keeping the last few hundred lines. Point to the log in the conventions' alert-mode section as the first place to look when an alert is missing.

**Blocked by:** 01

**Status:** resolved

- [x] A run with alert mode off and one with it on each write a line; the log is trimmed; tested as a module.
- [x] The conventions point to the log.

## Answer

Every hook run (alert mode on or off) appends `<time> <event> flag=yes|no reason=<text|none>` to `alert-hook.log` in the shared git folder beside the flag, trimmed to the last 300 lines (`alertLogPath`, `logHookRun` in `scripts/attention-signal.mjs`). Tested as a module in `tests/attention-signal.test.ts` (off and on lines, trimming, location). `docs/conventions.md` alert-mode section points to the log first.
