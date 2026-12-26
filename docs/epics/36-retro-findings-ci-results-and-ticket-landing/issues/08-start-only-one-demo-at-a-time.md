# 08: Start only one demo at a time

**Type:** implementation

**What to build:** The fix for [26/17](../../26-tooling-and-test-hardening/issues/17-start-only-one-demo-at-a-time.md). Of two demos started at nearly the same time in one checkout, only one runs. `scripts/demo-mode.mjs` looks for a running demo, cleans up old folders, and only then writes its own record, so a second demo that looks in between starts too and replaces the first one's record. See the [spec](../spec.md).

**Blocked by:** None

**Status:** ready-for-agent

- [ ] The demo creates its record in one step that fails when the file exists (the `wx` flag), before it cleans up old folders.
- [ ] A demo that finds the record already created reports the other demo as running or starting and exits, as it does today for a running demo, also when the other record is not fully written yet.
- [ ] A stale record is still removed, and the demo then starts.
- [ ] A test covers a second start between the look and the record. Demos with different `DISCFOLIO_NEXT_DIST_DIR` values still run side by side.
