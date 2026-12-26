# 05: Shorten the full check step

**Type:** implementation

**What to build:** Step 6 of [Building a ticket](../../../conventions/implementer.md#building-a-ticket) says only what every ticket needs. It is 17 lines, mostly about a check still queued at its timeout, which happened to no full check in epic 31. See the [spec](../spec.md).

**Blocked by:** None

**Status:** ready-for-agent

- [ ] Step 6 keeps: merge the integration branch, run the full check once (the quick one for a docs-only ticket), as a command of its own, in the foreground with a 10-minute timeout, and fix every failure. Each reason takes at most one clause.
- [ ] What to do with a check still queued at the timeout moves to [Check levels](../../../conventions/implementer.md#check-levels), beside the bullet about the queue, and step 6 links to it. No instruction is lost.
- [ ] Links to step 6 from other files still lead to the right text.
