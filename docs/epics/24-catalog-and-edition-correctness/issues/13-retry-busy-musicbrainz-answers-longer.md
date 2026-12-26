# 13: Retry busy MusicBrainz answers longer

**Type:** follow-up

Found while building [04](./04-measure-the-release-browse.md). On the evening
of 2026-12-26 half of 78 requests, sent a second or more apart, got HTTP 503. The one such answer whose headers were read had `Retry-After: 1` and the rate-limit zone `global`, so the whole service was probably busy, not this client too fast. `request` in `src/catalog/musicbrainz.ts` gives
up after three busy answers (`MAX_RETRIES`), which at that rate is about one
request in eight, if busy answers are independent. An Album with several Release
pages then often fails to finish its discovery or refresh in one go.

**Blocked by:** 04

**Status:** needs-triage

- [ ] Decide whether to allow more retries, within the request budget, when
      the service as a whole is busy.
