# 01: Queue every database write

**Type:** implementation

**What to build:** Writes that arrive at the same moment all succeed. One shared helper runs one write unit at a time, and every write the running app makes goes through it, single statements included. See the [spec](../spec.md). The fix for [24/15](../../24-catalog-and-edition-correctness/issues/15-keep-a-save-from-failing-on-a-locked-database.md).

**Blocked by:** None

**Status:** ready-for-agent

- [ ] Each pair of writes that the spec names, started in the same tick, succeeds in either order.
- [ ] A failed write reaches its caller and does not stop later writes.
- [ ] A write started inside another write cannot wait forever.
- [ ] A check fails when code in `src/` writes without the queue.
- [ ] No network call runs inside a queued write.
- [ ] `docs/database.md` describes the queue and when to use it.
