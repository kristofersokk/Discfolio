# 04: Measure the Release browse

**Type:** implementation

**What to build:** The work of [10/07](../../10-generated-musicbrainz-schemas-and-release-metadata/issues/07-measure-the-release-browse-against-musicbrainz.md). Time a live Release browse (`inc=recordings media labels artist-credits release-groups`, 100 per page) for an Album with many Releases, such as a popular reissued album, and check whether MusicBrainz shortens pages that include recordings. Then raise this request's budget above the 8-second `REFRESH_REQUEST_BUDGET`, lower its page size, or both. Needs network; respect the MusicBrainz rate limit.

**Blocked by:** None

**Status:** resolved

- [x] The Answer records the Albums tried, page sizes, response sizes and times.
- [x] The budget or page size is set from the measurement, with a test of the chosen value where it is used.

## Answer

Measured against the live service on 2026-12-26 around 22:45 UTC, with one
request at a time and at least a second between them. The page size stays at 100
and the budget at 8 seconds: the measurement supports neither raising the
budget nor lowering the page size.

MusicBrainz does shorten pages that include recordings: every page of an Album
with more Releases ended near 500 tracks, unless the `limit` ended it first. The browse
already continues from the number of Releases received, so short pages lose
nothing. Times run until the last byte; sizes are after decompression.

| Album (Releases)                | Limit | Offset | Returned | Tracks | Size   | Time   |
| ------------------------------- | ----- | ------ | -------- | ------ | ------ | ------ |
| The Dark Side of the Moon (155) | 100   | 0      | 52       | 500    | 512 kB | 592 ms |
| The Dark Side of the Moon       | 99    | 1      | 52       | 500    | 512 kB | 563 ms |
| The Dark Side of the Moon       | 100   | 3      | 52       | 498    | 510 kB | 556 ms |
| The Dark Side of the Moon       | 100   | 52     | 35       | 486    | 469 kB | 619 ms |
| The Dark Side of the Moon       | 100   | 100    | 29       | 487    | 460 kB | 455 ms |
| The Dark Side of the Moon       | 50    | 0      | 50       | 480    | 492 kB | 552 ms |
| The Dark Side of the Moon       | 49    | 1      | 49       | 470    | 482 kB | 508 ms |
| The Dark Side of the Moon       | 25    | 0      | 25       | 249    | 254 kB | 350 ms |
| Abbey Road (75)                 | 100   | 0      | 28       | 493    | 493 kB | 419 ms |
| Abbey Road                      | 99    | 1      | 28       | 493    | 494 kB | 421 ms |
| Abbey Road                      | 50    | 0      | 28       | 493    | 493 kB | 355 ms |
| Abbey Road                      | 49    | 1      | 28       | 493    | 494 kB | 581 ms |
| Abbey Road                      | 25    | 0      | 25       | 442    | 441 kB | 316 ms |
| Thriller (87)                   | 100   | 0      | 42       | 477    | 527 kB | 604 ms |
| Thriller                        | 99    | 1      | 41       | 468    | 517 kB | 520 ms |
| Thriller                        | 50    | 0      | 42       | 477    | 527 kB | 447 ms |
| Thriller                        | 49    | 1      | 41       | 468    | 517 kB | 540 ms |
| Thriller                        | 25    | 0      | 25       | 225    | 257 kB | 293 ms |
| The Wall (97)                   | 100   | 0      | 19       | 494    | 440 kB | 398 ms |
| The Wall                        | 100   | 19     | 19       | 494    | 444 kB | 368 ms |
| The Wall                        | 25    | 2      | 19       | 494    | 440 kB | 344 ms |

- Slow query or slow server: a one-Release browse without `inc` took 56 to 169
  ms between these, so most of a page's time is its own content, not a slow server. Blue Monday (6 Releases, 22 kB) took 123 ms.
- Caching: one exact repeat, minutes after the first, took 111 ms and was
  probably cached; another took 598 ms. The rows with an offset of 1 or 3 ask
  for nearly the same page under a URL of its own, and agree with the first
  requests.
- Busy answers: 39 of the 78 requests in the two runs got HTTP 503. The headers were read for one such answer, outside the runs: `Retry-After: 1` and the rate-limit zone `global`, which suggests a limit of the whole service and not of this client. The
  budget covers them: a second for the turn, both retries (1 and 2 seconds) and
  the slowest page take under 5 seconds. Three busy answers in a row fail
  whatever the budget; that is [13](./13-retry-busy-musicbrainz-answers-longer.md).
- Not covered: one evening only, so a much slower service was not seen. The
  budget leaves more than 3 seconds for it.

`tests/release-browse-budget.test.ts` pins both values on a fake clock. The
values did not change, so its tests were seen failing with other ones: a budget
of 4 seconds timed out in the busy case, 15 seconds waited for an answer that came after 8, and a
limit of 50 failed the page size assertion.
