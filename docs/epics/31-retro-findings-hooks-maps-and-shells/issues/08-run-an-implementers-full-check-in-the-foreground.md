# 08: Run an implementer's full check in the foreground

**Type:** implementation

**What to build:** An implementer subagent runs its full check in the foreground with a 10-minute timeout. A subagent that waits for a background check stops, and each stop wakes the coordinator with an empty report: in epic 34 that happened nine times, once or twice for each of the seven agents that ran a full check. The hook that forced background runs is gone since 34/01. See the [spec](../spec.md).

**Blocked by:** 03

**Status:** resolved

- [x] Step 6 of [Building a ticket](../../../conventions/implementer.md#building-a-ticket) says to run the full check in the foreground with a 10-minute timeout, and why.
- [x] It says what to do when the queue from 03 makes the check wait so long that the timeout would cut it off.
- [x] [Always](../../../conventions/always.md) and Check levels still allow both ways for other sessions and link to the step instead of repeating it.

## Answer

Step 6 of Building a ticket says to run the full check in the foreground with a
10-minute timeout, and why; Always and Check levels link to it. Tried on
2026-12-26 with `takeTurn` against a held lock: a 5-second timeout in Bash and in
PowerShell did not kill the waiting run but moved it to the background, so it
can be left behind. Stopping it by id killed it; the other one took the lock
once the holder was stopped, and a bounded foreground loop saw it finish.
