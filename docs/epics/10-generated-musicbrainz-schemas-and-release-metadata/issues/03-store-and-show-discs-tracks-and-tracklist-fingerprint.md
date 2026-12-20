# 03: Store and show discs, track counts and the tracklist fingerprint

**Type:** implementation

**What to build:** Each Release shows how many discs it has, each disc's format (such as 2× 12" Vinyl or CD + DVD) and its total track count on its card, and its metadata table lists each disc's position, format, title and track count. The tracklist fingerprint is stored for each Release. Missing details show as unknown, and stored values survive failed or incomplete refreshes.

**Blocked by:** 02: Validate MusicBrainz responses with the generated schemas.

**Status:** ready-for-agent

- [ ] Release discovery fetches Releases by release group, paged by 100, with recordings, media, labels and artist credits included, reusing the release-discovery freshness cache and the client's rate limiting.
- [ ] Store disc count, each disc's position, format and title, per-disc and total track counts, and the tracklist fingerprint (sorted set of recording MBIDs across all discs) as catalog values (ADR 0002). A Release without tracks in MusicBrainz has no fingerprint, distinct from an empty one, and unknown track counts.
- [ ] Add the columns to the baseline migration in place and update the generated schema snapshot.
- [ ] Release cards show disc count, per-disc formats and total tracks; metadata tables show the per-disc details with provenance.
- [ ] Route tests with recorded, trimmed fixtures cover: a multi-disc vinyl Release; a Release without tracks; the five Releases of RAYE's _This Music May Contain Hope_ sharing one fingerprint; a response missing an included field is an error and erases nothing; a failed refresh keeps stored values.
