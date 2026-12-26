# 17: Start only one demo at a time

**Type:** implementation

**What to build:** Of two demos started at nearly the same time in one checkout, only one runs.

`scripts/demo-mode.mjs` looks for a running demo and writes its own record a moment later, after cleaning up old folders. A second demo that looks in between finds none and starts too, and the later record replaces the earlier one, so `npm run demo -- --stop` stops only one. Found by reading the code while fixing the review of epic 26, not reproduced. On Windows two `npm run shot` are safe, because the first demo's log is locked; two `npm run demo`, or two shots on Linux and macOS, are not.

Suggested fix: create the record with the `wx` flag before the cleanup, and treat an existing file as a running demo.

**Blocked by:** None

**Status:** needs-triage
