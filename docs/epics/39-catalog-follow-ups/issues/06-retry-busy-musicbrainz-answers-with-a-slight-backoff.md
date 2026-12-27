# 06: Retry busy MusicBrainz answers with a slight backoff

**Type:** implementation

**What to build:** The fix for [24/13](../../24-catalog-and-edition-correctness/issues/13-retry-busy-musicbrainz-answers-longer.md). A request that gets HTTP 429 or 503 is tried up to five times, with waits that start at 1 second and grow by half each time. See the [spec](../spec.md).

**Blocked by:** None

**Status:** ready-for-agent

- [ ] The waits are 1, 1.5, 2.25 and 3.4 seconds, or what `Retry-After` asks for when that is longer. A wait above `MAX_RETRY_DELAY` still gives up at once.
- [ ] `REFRESH_REQUEST_BUDGET` leaves room for all five tries, about 14 seconds, and its comment says why. A request still ends when its budget does.
- [ ] Requests stay at least one second apart.
- [ ] Tests cover success on the fifth try, giving up after it, and a longer `Retry-After`.
