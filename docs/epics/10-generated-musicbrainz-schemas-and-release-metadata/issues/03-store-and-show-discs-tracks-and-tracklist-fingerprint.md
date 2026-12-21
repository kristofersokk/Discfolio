# 03: Store and show discs, track counts and the tracklist fingerprint

**Type:** implementation

**What to build:** Each Release shows how many discs it has, each disc's format (such as 2× 12" Vinyl or CD + DVD) and its total track count on its card, and its metadata table lists each disc's position, format, title and track count. The tracklist fingerprint is stored for each Release. Missing details show as unknown, and stored values survive failed or incomplete refreshes.

**Blocked by:** 02: Validate MusicBrainz responses with the generated schemas.

**Status:** resolved

- [x] Release discovery fetches Releases by release group, paged by 100, with recordings, media, labels and artist credits included, reusing the release-discovery freshness cache and the client's rate limiting.
- [x] Store disc count, each disc's position, format and title, per-disc and total track counts, and the tracklist fingerprint (sorted set of recording MBIDs across all discs) as catalog values (ADR 0002). A Release without tracks in MusicBrainz has no fingerprint, distinct from an empty one, and unknown track counts.
- [x] Add the columns to the baseline migration in place and update the generated schema snapshot.
- [x] Release cards show disc count, per-disc formats and total tracks; metadata tables show the per-disc details with provenance.
- [x] Route tests with recorded, trimmed fixtures cover: a multi-disc vinyl Release; a Release without tracks; the five Releases of RAYE's _This Music May Contain Hope_ sharing one fingerprint; a response missing an included field is an error and erases nothing; a failed refresh keeps stored values.

## Answer

- **Request.** `browseReleases` in `src/catalog/musicbrainz.ts` replaces the
  Release search: `release?release-group=…&limit=100` with
  `inc=recordings media labels artist-credits release-groups`, through the
  client's queue and the existing release-discovery freshness cache.
  `release-groups` keeps the Album-group classifications the search used to
  return. Its narrowed schema requires `media`, each medium's `tracks` with
  a recording ID (also for `pregap` and `data-tracks` when present),
  `label-info`, `artist-credit` and `release-group`; a missing one fails the
  page with 502 and writes nothing. Labels are requested and validated but
  stored by 04.
- **Stored model** (`catalog_releases`, added to `001-create-schema` in
  place; `tests/baseline-migration.test.ts` passes):
    - `discs` (JSON, nullable): one `{ position, format, title, trackCount }`
      per medium; an empty format or title is `null`. Null when MusicBrainz
      lists no media, so the disc count is `discs.length` or unknown.
    - `track_count` (integer, nullable): the total, known only when every
      disc lists tracks. A disc's own count is `null` when it lists none.
    - `tracklist_fingerprint` (JSON, nullable): the sorted, distinct
      recording MBIDs of every track, pregap and data track on all discs, as
      an array rather than a hash so that spec 11 can compare tracklists
      (ADR 0005's Expanded edition). Null when any disc lists no tracks,
      which an empty list is not. Not in the API response, and not a catalog
      value with provenance, because it is derived and never corrected.
    - `discs` and `trackCount` are also catalog values in
      `metadata_values` with per-source provenance (ADR 0002), like title
      and status: the columns hold the displayed value, so a `user`
      correction wins over MusicBrainz after a refresh.
    - A refresh writes only known values. While a stored Release has a
      complete tracklist, a refresh that lists a disc without tracks keeps
      the stored discs, total and fingerprint together.
- **API.** `catalogReleaseSchema` gains `discs` and `trackCount`
  (default `null`). `src/library/editions.ts` maps stored Releases with one
  `catalogReleaseResult` instead of three copies.
- **UI.** Release cards show `releaseDiscSummary`
  (`src/library/release-presentation.ts`) under the format summary:
  `2 discs: 2× 12" Vinyl · 17 tracks`, `2 discs: CD + DVD · Track count
  unknown`, or `Discs and tracks unknown`. The metadata table has Discs
  (`Disc 1: 12" Vinyl, Act I (Autumn) / Act II (Winter), 8 tracks; …`) and
  Track count rows with their origin. The design was not chosen with the
  user in rounds: follow-up [09](./09-choose-the-release-card-disc-summary-design.md).
- **Fixtures.** `tests/fixtures/musicbrainz/this-music-may-contain-hope-releases.json`
  is a live MusicBrainz response, recorded on 2026-12-21 from the request
  above for Release Group `ae1ff272-3682-4e39-8f9b-2a9eb30eddc3` and
  trimmed (no cover-art, text-representation or ASIN; artists, labels, areas
  and recordings cut to IDs and names). Its five Releases are two Digital
  Media, a CD and two 2×12" coloured vinyls (clear mint, marigold yellow,
  each a Gatefold Cover with disc titles), all with the same 17
  recordings. The cases without tracks, without media, missing includes and
  with pregap and data tracks are derived from it in the tests.
- **Demo.** The demo seed stores discs, totals and fingerprints, and the demo
  catalog server answers the browse with media and tracks. The two RAYE
  Releases carry their real recordings; other preview Releases list discs
  without tracks, so they show unknown track counts.
- **Tests.** `tests/release-metadata.test.ts` covers the request, the five
  RAYE Releases sharing one fingerprint, a Release without tracks or media,
  missing includes (502, nothing erased), a failed refresh, collector
  corrections surviving a refresh, a partial tracklist on refresh, and
  pregap and data tracks. `tests/release-order.test.ts` covers the card
  summary and `tests/release-discovery-browser.test.ts` the card line and
  metadata rows. Fake MusicBrainz servers in `album-search`, `artwork`,
  `browser`, `collection-model`, `eligibility`, `musicbrainz-validation`
  and `release-discovery` now answer the browse shape with the included
  fields; one fixture without media sends `media: []`, as MusicBrainz does.
  `artist-browser`'s fake answers discovery browses (with recordings)
  apart from eligibility browses, which it counts. The only changed
  assertions add the new `discs` provenance and the new `inc` value.
- **Docs.** `docs/database.md` and `docs/user-guide.md` describe the new
  values.
- **Follow-ups:** [07](./07-measure-the-release-browse-against-musicbrainz.md)
  (timing of 100-Release pages with recordings),
  [08](./08-count-dropped-list-items-in-lenient-parsing.md) (dropped list
  items and paging, from 02's parser) and
  [09](./09-choose-the-release-card-disc-summary-design.md).
- `tests/browser.test.ts` "refresh is explicit and preserves collector
  corrections" failed once in a full run (it passed three runs alone): the
  hero artwork check after a revisit read an image that was still loading,
  as in 02. It now polls the re-resolved image for up to 10 seconds until it
  shows a loaded picture; the assertion is unchanged.
- Checks, after merging the integration tip (no new commits):
  `npm run format:check`, `npm run lint`, `npm run typecheck`, `npm test`
  (147 passed, 0 failed), `npm run build` and `npm run test:standalone`
  pass.
- The schema snapshot is local and ignored by Git, so there was nothing to
  commit for it.
