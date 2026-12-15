# MusicBrainz batching options for artist discography eligibility

Researched: 2026-12-15. Scope: ticket 17
([issue](../issues/17-optimize-artist-discography-discovery.md)). Can release
status be obtained for release groups in batches or richer browse responses
without weakening the rule against excluding groups on incomplete release
data? This is research, not a decision.

Citation keys: **[API]** <https://musicbrainz.org/doc/MusicBrainz_API>;
**[RL]** <https://musicbrainz.org/doc/MusicBrainz_API/Rate_Limiting>;
**[RNG]** `metabrainz/mmd-schema` `schema/musicbrainz_mmd-2.0.rng`
(master); **[WS-RG]** `metabrainz/musicbrainz-server`
`lib/MusicBrainz/Server/Controller/WS/2/ReleaseGroup.pm` (master);
**[DATA-RG]** `lib/MusicBrainz/Server/Data/ReleaseGroup.pm` (master);
**[R-musicbrainz]** local `src/catalog/musicbrainz.ts`. Line numbers are for
master at research time.

## Summary

- **No batch status lookup exists.** Release-group browse `inc=` supports
  only `artist-credits` (plus annotation/tags/genres/ratings), and the
  release-group schema element has no status field. Status lives on
  releases. [API] Browse "inc="; [RNG:478-573] (release-group: title,
  disambiguation, first-release-date, primary/secondary types); [RNG:365-371]
  (release has optional `status`).
- **Lookup `inc=releases` is not a safe batch.** It is one entity, linked
  entities are capped at 25, and the docs say to browse for the rest. [API]
  "Subqueries". The server nests at most 25 (`$MAX_ITEMS`). [WS-RG:74, 97-98]
- **`release-group-status=website-default` is not equivalent** to the app's
  rule (below). At most a hint, never exclusion evidence.
- **Best candidate to investigate:** browse `release?artist=<MBID>
  &inc=release-groups` (up to 100 per page, status per release) to cover many
  groups per request. It has coverage gaps (collaborations, track-artist
  releases, 500-track page cap), so anything not provably complete must stay
  `unknown`.
- The ~1 request/second per-IP limit remains; batching helps only by
  reducing request count. [RL] "Source IP address"

## Relevant API facts

| Fact                                                                                                                                                                               | Source                                                            |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| Three request kinds: lookup, browse, search.                                                                                                                                       | [API] "Introduction"                                              |
| Release-group browse linked entities: `artist`, `collection`, `release`. Release browse: `area, artist, collection, label, track, track_artist, recording, release-group`.         | [API] "Linked entities"                                           |
| Release-group browse `inc`: `artist-credits`. Release browse `inc`: `artist-credits, labels, recordings, release-groups, media, discids, isrcs`.                                   | [API] Browse "inc="                                               |
| `status` filters releases (`official, promotion, bootleg, pseudo-release, withdrawn, cancelled`); `type` filters release groups.                                                   | [API] "Release (Group) Type and Status"                           |
| Browse paging: default limit 25, max 100.                                                                                                                                          | [API] "Paging"                                                    |
| Release browse returns at most ~500 tracks per page, so fewer than `limit` releases may return (at least one always). **Advance `offset` by the number returned, not by `limit`.** | [API] "Paging", special note for releases                         |
| Browse order is consistent; no custom sort.                                                                                                                                        | [API] "Browse"                                                    |
| `release?artist=` returns releases credited to the artist; `track_artist` returns releases where the artist is only in track credits.                                              | [API] "Linked entities" note                                      |
| Only documented multi-ID request is `url?resource=` (up to 100). No multi-MBID batch for releases/release groups is documented.                                                    | [API] "url (by text)"                                             |
| IPs averaging over 1 request/second get 503 for all requests until the rate drops; User-Agent must identify the app.                                                               | [RL] "Source IP address", "Provide meaningful User-Agent strings" |

## `release-group-status`

Documented special filter on artist release-group browse:
`release-group-status=website-default|all`; the default website overview
excludes groups containing only promotional, bootleg or pseudo-release
releases. [API] "Release (Group) Type and Status". Server behaviour:

- Any value other than `website-default` means show all. [WS-RG:134-141]
- `website-default` keeps a group if it has an official release (one path also
  accepts withdrawn), **or** has no release with non-null status ("so people
  fix the status"). [DATA-RG:438-443, 614-617]

Implications:

- It also excludes bootleg-only and promotion-only groups, not just
  pseudo-only groups, and its two code paths differ on withdrawn. That
  conflicts with ticket 17's need to preserve bootlegs.
- Its response carries no per-group status, so excluded groups yield no
  reusable evidence, and kept groups still need proof they are not
  pseudo-only (or an `unknown` classification).
- The app currently passes `release-group-status=all`.
  [R-musicbrainz:640-649]

## Current per-group evidence flow (for comparison)

`browseReleaseEligibilityPage` browses `release?release-group=<id>&limit=100`,
requires numeric `release-count` and a non-empty page when `offset < count`,
and marks `unknown` for any release with missing/blank `status`; a group is
`ineligible` only if all pages were read, a pseudo release was seen, and none
were unknown or eligible. [R-musicbrainz:560-628] Any batching design must
preserve: complete pagination, per-release status present, unknown on any gap.

## Batching candidates

1. **Release browse by artist with `inc=release-groups`.** Each release has
   `status` [RNG:365-371] plus its group. Risks:
    - Covers only artist-credited releases; collaborations/track-artist
      appearances need `track_artist` browsing. [API] "Linked entities". A
      group with releases outside this stream cannot be proven pseudo-only
      from it; keep `unknown` or fall back to the per-group browse.
    - 500-track page cap gives variable page sizes; advance by returned count.
      [API] "Paging"
    - Many editions can mean more pages than groups, so savings are not
      guaranteed; needs measurement.
2. **`status=`-filtered release browse** (e.g. `pseudo-release`) can find
   candidates but cannot prove absence of non-pseudo releases, so it cannot
   justify exclusion. [API] "Release (Group) Type and Status"
3. **Lookup `inc=releases`** per group: still one request per group and capped
   at 25. [API] "Subqueries"; [WS-RG:74, 97-98]
4. **Reuse stored catalog evidence**: local concern, not covered by
   MusicBrainz docs (see tickets 15/18).

## Safe request/response semantics to preserve

- Missing/blank `status`, or a short/empty page, is `unknown`; `status` is
  optional in the schema [RNG:365-371] and the server treats status-less
  releases as unclassified. [DATA-RG:438-443]
- Never infer absence from a partial page: page until `offset >=
  release-count`, advancing by items returned. [API] "Paging"
- 503 is throttling, not evidence; keep the shared one-request-per-second
  budget and retry. [RL] "How throttling works"
- `website-default` and `status=` filters hide data by design; their results
  are hints, not proof of ineligibility.

## Gaps and uncertainties

- Docs only promise "consistent" browse ordering, not stability across edits.
  [API] "Browse"
- No live measurement; savings of candidate 1 are unverified, as is whether
  JSON `release?artist=…&inc=release-groups` always nests the group id.
- Server source read from `master`; production may differ.
- Search API not reviewed.
