# 11: Count tracks, not recordings, in Edition names

**Type:** follow-up

Found in the code review of [03](./03-correct-derived-editions.md). An
Edition's `track_count`, and the counts in names such as "Deluxe edition
(18 tracks)" and "Expanded edition (+1 track)", come from the tracklist
fingerprint, which lists each recording once. A Release that repeats a
recording, for example a bonus disc with alternative mixes stored as the
same recording, gets a smaller count in its Edition name than its Release
card shows.

**Blocked by:** None.

**Status:** needs-triage

- [ ] Decide whether names count tracks (from the Releases' track counts)
      or recordings, and say "recordings" if it stays the latter.

## Comments

- 2026-12-25: Decided in the follow-up triage; replaced by [24/11](../../24-catalog-and-edition-correctness/issues/11-count-tracks-in-edition-names.md), which resolves this issue.
