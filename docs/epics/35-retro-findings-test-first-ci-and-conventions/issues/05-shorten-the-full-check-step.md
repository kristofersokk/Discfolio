# 05: Shorten the full check step

**Type:** implementation

**What to build:** Step 6 of [Building a ticket](../../../conventions/implementer.md#building-a-ticket) says only what every ticket needs. It is 17 lines, mostly about a check still queued at its timeout, which happened to no full check in epic 31. See the [spec](../spec.md).

**Blocked by:** None

**Status:** resolved

- [x] Step 6 keeps: merge the integration branch, run the full check once (the quick one for a docs-only ticket), as a command of its own, in the foreground with a 10-minute timeout, and fix every failure. Each reason takes at most one clause.
- [x] What to do with a check still queued at the timeout moves to [Check levels](../../../conventions/implementer.md#check-levels), beside the bullet about the queue, and step 6 links to it. No instruction is lost.
- [x] Links to step 6 from other files still lead to the right text.

## Answer

Step 6 keeps the instruction with one clause per reason. The queued case is now
a bullet in Check levels, after the one about the queue. The links to step 6 in
Always and Check levels point to Building a ticket and still lead to the right
text.
