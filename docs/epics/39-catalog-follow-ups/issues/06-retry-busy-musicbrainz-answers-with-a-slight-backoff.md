# 06: Retry busy MusicBrainz answers with a slight backoff

**Type:** implementation

**What to build:** The fix for [24/13](../../24-catalog-and-edition-correctness/issues/13-retry-busy-musicbrainz-answers-longer.md). A request that gets HTTP 429 or 503 is tried up to five times, with waits that start at 1 second and grow by half each time. See the [spec](../spec.md).

**Blocked by:** None

**Status:** resolved

- [x] The waits are 1, 1.5, 2.25 and 3.4 seconds, or what `Retry-After` asks for when that is longer. A wait above `MAX_RETRY_DELAY` still gives up at once.
- [x] `REFRESH_REQUEST_BUDGET` leaves room for all five tries, about 14 seconds, and its comment says why. A request still ends when its budget does.
- [x] Requests stay at least one second apart.
- [x] Tests cover success on the fifth try, giving up after it, and a longer `Retry-After`.

## Answer

`request` in `src/catalog/musicbrainz.ts` waits `RETRY_DELAYS`, 1, 1.5, 2.25 and 3.4 seconds, after the first four busy answers, or what `Retry-After` asks for when that is longer, and gives up after the fifth try. The waits hold the shared queue as before, so requests stay a second apart, and a wait above 30 seconds still gives up at once.

`REFRESH_REQUEST_BUDGET` is 14 seconds: one for the turn, 8.15 of waits and five answers of up to about 0.6 seconds make about 12.3. A longer `Retry-After` can use up the budget before the fifth try; the request then ends as timed out.

**After giving up,** the next request waits only its usual second, or the last `Retry-After`. Before, it also waited the next step of the backoff, which would now be 5 seconds of its own budget and could cost it its last try.

**Other time limits.** One was shorter than the new budget: `tests/artwork.test.ts` expected a refresh with a stalled MusicBrainz to end within 12 real seconds. It now uses a fake clock, which also saves the 8 seconds it waited. The others are not in the way:

- no route, page or server setting limits how long a discovery, refresh, search or discography request may take;
- the 3-second limit in `src/app/artists/[id]/discography.tsx` is for the eligibility route, which only reads the database;
- the 1.5 and 8-second limits in `src/library/artwork.ts` and `src/catalog/artist-image.ts` are for Cover Art Archive and Wikimedia requests, each with its own;
- browser tests wait 5 to 30 seconds for content, but no fake catalog in them answers busy. The 30 seconds of `npm run shot` outlast one request.

**Tests seen failing first,** in `tests/release-browse-budget.test.ts` on a fake clock: success on the fifth try (failed as busy), giving up after five tries (3 tries), `Retry-After` of 3 and then 1 second (waits of 3 and 2 seconds instead of 3 and 1.5) and the end of the budget (8 seconds instead of 14). A `Retry-After` of 31 seconds giving up at once passed before too. `tests/album-search.test.ts` no longer gives up after three real busy answers; the fake-clock test covers it.
