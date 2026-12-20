# 10: Generated MusicBrainz schemas and Release metadata

Status: ready-for-agent

## Problem Statement

The MusicBrainz client checks every response field by hand. That code is long,
easy to get subtly wrong, and keeps no record of which fields MusicBrainz can
return. Fields that only appear when a request asks for them with `inc` fail
silently when the include is forgotten. Collectors also miss Release details
that MusicBrainz already provides: how many discs a Release has, the format of
each disc, track counts, disc titles, packaging, the disambiguation that tells
coloured vinyls apart, barcodes, labels and catalog numbers, and where and when
a Release came out.

## Solution

Download the MusicBrainz OpenAPI files from apis.io into the repository and
generate Zod schemas from them with a committed script and an overlay that
corrects their known gaps. The MusicBrainz client uses the generated schemas,
and each request declares the includes it asks for together with a schema that
requires the fields those includes return. Use this to extract and store more
Release metadata as catalog values, and show it on Release cards and in
metadata tables. The tracklist fingerprint is stored too, as a basis for
spec 11.

## User Stories

1. As a collector, I want each Release to show how many discs it has, so that I can tell single and double albums apart.
2. As a collector, I want each disc's format shown, such as 2× 12" Vinyl or CD + DVD, so that mixed-format Releases are clear.
3. As a collector, I want the total track count of each Release, so that I can spot Releases with bonus tracks.
4. As a collector, I want per-disc track counts and disc titles in the metadata table, so that I can check which disc holds what.
5. As a collector, I want the Packaging shown, such as Gatefold Cover or Jewel Case, so that I can identify my physical copy.
6. As a collector, I want the disambiguation shown, such as "marigold yellow vinyl", so that I can tell otherwise identical pressings apart.
7. As a collector, I want the barcode in the metadata table, so that I can match a Release to the copy in my hand.
8. As a collector, I want labels with their catalog numbers, so that I can identify a pressing by its label and catalog number.
9. As a collector, I want every release country and date, not only the first, so that I can see where a Release came out.
10. As a collector, I want the Release status, such as Official or Bootleg, so that unofficial Releases stand out.
11. As a collector, I want MusicBrainz's data quality shown in the metadata table, so that I know how much to trust the details.
12. As a collector, I want missing details shown as unknown rather than zero or empty, so that missing catalog data is not mistaken for facts.
13. As a collector, I want these details kept after a refresh fails, so that a MusicBrainz outage does not erase what was known.
14. As a collector, I want my corrections to these details to survive a refresh, so that my fixes are not overwritten.
15. As a maintainer, I want the MusicBrainz OpenAPI files committed, so that schema changes show up in review.
16. As a maintainer, I want a script that downloads the OpenAPI files, so that updating them is one command.
17. As a maintainer, I want a script that generates the Zod schemas, so that response validation follows the published schema.
18. As a maintainer, I want an overlay for corrections to the OpenAPI files, so that known gaps such as missing release events are fixed in one reviewed place.
19. As a maintainer, I want each MusicBrainz request to declare its includes together with a schema that requires the matching fields, so that a forgotten include fails loudly.
20. As a maintainer, I want unexpected extra fields ignored and invalid optional fields treated as unknown, so that small MusicBrainz changes do not break browsing.
21. As a maintainer, I want a check that the generated output matches the committed OpenAPI files and overlay, so that nobody edits generated code by hand.
22. As a maintainer, I want the tracklist fingerprint stored for each Release, so that Editions can be derived without fetching again.

## Implementation Decisions

- Source: the MusicBrainz OpenAPI files hosted on apis.io, one per entity.
  They are not official, because MusicBrainz publishes no OpenAPI, and are
  known to be incomplete: the Release schema has no `release-events` or
  `aliases`. Download only the entities Discfolio calls: releases, release
  groups, artists and URLs. Add more when a new call needs one.
- Two npm scripts: one downloads the OpenAPI files into a committed directory,
  and one generates a committed TypeScript module of Zod 4 schemas. Use an
  existing OpenAPI-to-Zod generator that supports Zod 4, chosen during
  implementation; `@hey-api/openapi-ts` with its Zod plugin is the starting
  candidate. Generated files are excluded from formatting and linting, or
  formatted as part of generation, so the checks pass.
- An overlay file, applied before generation, corrects the downloaded files:
  it adds `release-events`, `aliases` and anything else found missing or
  wrong. Each correction is commented with the evidence.
- Includes: fields that only appear with a particular `inc` are optional in the
  generated schemas. Each request function in the MusicBrainz client declares
  its `inc` list and a schema narrowed from the generated one that makes those
  fields required, such as a Release with recordings. The `inc` value and the
  narrowed schema are defined side by side, so they cannot drift apart.
- Parsing is lenient where the data is optional: unknown keys are ignored, and
  an invalid optional field becomes unknown and is logged. A missing field
  that the narrowed schema requires is an error for that response.
- The hand-written field checks in the MusicBrainz client are replaced by the
  generated schemas. The client's return types stay domain-shaped. Callers do
  not receive raw MusicBrainz objects.
- Release metadata stored as catalog values (ADR 0002), per Release:
    - disc count;
    - each disc's position, format and title;
    - track count per disc and in total;
    - Packaging;
    - disambiguation;
    - barcode;
    - labels with catalog numbers;
    - release events, each a country and a date;
    - status;
    - data quality;
    - the tracklist fingerprint.
- The tracklist fingerprint is derived from the set of recording MBIDs on all
  discs, sorted. A Release whose tracks are not in MusicBrainz has no
  fingerprint, which is different from an empty one.
- Not stored: ASIN, language and script, aliases, disc IDs and cover-art
  flags, because nothing uses them.
- Release discovery fetches Releases by release group, paged by 100, with
  recordings, media, labels and artist credits included. It reuses the
  existing release-discovery freshness cache and the client's rate limiting.
- Schema: the new columns are added to the baseline migration in place (see
  spec 09), and the generated schema snapshot is updated.
- Release cards show disc count and per-disc formats, total tracks, Packaging
  and disambiguation where present. Metadata tables show every stored field
  with its provenance.

## Testing Decisions

- Good tests check what the API returns and what the database holds for given
  MusicBrainz responses, not the generator's internals.
- Generation check: running the generator on the committed OpenAPI files and
  overlay produces no diff from the committed output. This runs as a test, so
  CI catches hand edits and stale output.
- Route tests with the fake MusicBrainz HTTP server and a temporary database,
  following the existing Release-discovery and metadata-refresh tests:
    - a multi-disc vinyl Release with disambiguation, Packaging, labels and
      release events is stored and returned with every field;
    - a Release without tracks has no fingerprint and unknown track counts;
    - a response that is missing a field its include should return is reported
      as an error and does not erase stored values;
    - a failed refresh keeps the stored values;
    - collector corrections survive a refresh.
- Fixtures are recorded MusicBrainz responses, trimmed. One is the five
  Releases of RAYE's _This Music May Contain Hope_, which share one fingerprint
  across Digital, CD and two coloured vinyls.
- A browser test, or the visual review in demo mode, checks that the new
  details appear on Release cards.

## Out of Scope

- Deriving and naming Editions (spec 11).
- Redesigning the Releases list (spec 12).
- Cover Art Archive and other MusicBrainz-adjacent APIs.
- Contributing corrections back to apis.io or MusicBrainz.

## Further Notes

Depends on spec 08. Spec 11 depends on this one for the tracklist
fingerprint. The apis.io catalog is reached through its public artifact URLs;
no key is needed.
