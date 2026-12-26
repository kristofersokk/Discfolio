# 08: Start only one demo at a time

**Type:** implementation

**What to build:** The fix for [26/17](../../26-tooling-and-test-hardening/issues/17-start-only-one-demo-at-a-time.md). Of two demos started at nearly the same time in one checkout, only one runs. `scripts/demo-mode.mjs` looks for a running demo, cleans up old folders, and only then writes its own record, so a second demo that looks in between starts too and replaces the first one's record. See the [spec](../spec.md).

**Blocked by:** None

**Status:** resolved

- [x] The demo creates its record in one step that fails when the file exists (the `wx` flag), before it cleans up old folders.
- [x] A demo that finds the record already created reports the other demo as running or starting and exits, as it does today for a running demo, also when the other record is not fully written yet.
- [x] A stale record is still removed, and the demo then starts.
- [x] A test covers a second start between the look and the record. Demos with different `DISCFOLIO_NEXT_DIST_DIR` values still run side by side.

## Answer

`claimRecord` in `scripts/demo-record.mjs` creates the record with the `wx` flag, and `scripts/demo-mode.mjs` calls it before anything else. When there is a record already, it returns the other demo, and the script reports it and exits with code 0 as before.

- **A record that is not fully written yet** counts as a demo that is starting, reported without its process id. After 10 seconds it counts as damaged, and so as stale.
- **A stale record** is removed under a lock (`scripts/lock-file.mjs`), and only if it has not changed since it was found stale. On Windows, finding that out takes about a second, in which another demo may have replaced the record with its own. `npm run shot` removes stale records in the same way.
- `pidAlive` moved to `scripts/processes.mjs`, because the lock file and the demo record now both need it.

Tests seen failing first, in `tests/demo-record.test.ts` against a `claimRecord` that looked and then wrote, as the script did: of four demos started together, with no record and with a stale one, all four got the record (4 instead of 1); an incomplete record was overwritten; and `demo-mode.mjs` started beside an incomplete record instead of giving way. The tests for a stale record and a running demo passed from the start, because they show what must stay. The file also passes on Linux through `npm run test:linux`.

Tried on Windows with a stale record and two real demos started at once: one ran, and the other named it and exited. A demo with another `DISCFOLIO_NEXT_DIST_DIR` ran beside them.
