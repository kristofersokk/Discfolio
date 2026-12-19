# 06: Real catalog collection experience

Status: ready-for-agent

## Problem Statement

Artist pages lack images, catalog sources clutter ordinary browsing, and
repeated Artist and Album searches require unnecessary requests. Album covers
opened from the Library or Wishlist do not reliably animate. Edition controls
are arranged vertically, and Release cards can display duplicated vinyl
counts, unclear region codes, and insufficient pressing details.

Collectors cannot yet browse and reconcile Discogs Releases alongside
MusicBrainz Releases as a unified catalog. The current demo uses synthetic
Albums and placeholder artwork, so it does not demonstrate a realistic
collection or provide useful visual examples.

## Solution

Add verified Artist images, quieter source presentation with detailed metadata
tables, persistent search caching, working cover transitions, and clearer
Edition and Release cards. Discover Discogs Releases alongside MusicBrainz
Releases, reconcile sufficiently supported unique matches without losing saved
data, and show useful Discogs descriptions and notes with required attribution.

Replace the synthetic demo collection with isolated, verified real Albums and
create a representative visual-review list. Keep the application useful
offline and when individual catalog providers fail.

## User Stories

1. As a collector, I want an image of the correct Artist on their page, so that the discography has a recognizable visual identity.
2. As a collector, I want a neutral placeholder when no trustworthy image is available, so that a different Artist is not misrepresented.
3. As a collector, I want permitted Artist images reused offline, so that artist pages remain useful without a connection.
4. As an image rights holder, I want required credit displayed near an image, so that its license conditions can be respected.
5. As a collector, I want Artist discographies free of ordinary metadata-source labels, so that Album lists are less cluttered.
6. As a collector, I want an Artist metadata table in its three-dot menu, so that I can inspect sources when needed.
7. As a collector, I want an Album metadata table in its three-dot menu, so that I can inspect Album provenance.
8. As a collector, I want an Edition metadata table in its three-dot menu, so that I can inspect available Edition details.
9. As a collector, I want a Release metadata table in its three-dot menu, so that I can inspect the pressing's data.
10. As a collector, I want conflicting catalog values visible in metadata tables, so that I can understand the displayed value.
11. As a collector, I want a locally inferred or unknown origin identified honestly, so that I do not mistake it for a catalog fact.
12. As a collector, I want required Discogs attribution beside its data, so that the provider is credited without unnecessary labels elsewhere.
13. As a collector, I want Artist searches cached across restarts, so that repeated searches return promptly.
14. As a collector, I want Album searches cached across restarts, so that repeated searches return promptly.
15. As a collector, I want stale search results shown while they refresh, so that I can browse without waiting unnecessarily.
16. As a collector, I want a manual search refresh, so that I can request updated results.
17. As a collector, I want incomplete and failed search pages identified, so that partial results are not mistaken for complete results.
18. As an offline collector, I want cached search results clearly identified, so that I can use them without assuming they are current.
19. As a collector, I want old searches to expire, so that search history does not accumulate indefinitely.
20. As a collector, I want to clear cached searches without deleting my collection, so that I can control my search history.
21. As a collector, I want a Library Album's displayed cover to animate into its Album page, so that navigation retains visual continuity.
22. As a collector, I want the same transition from my Wishlist, so that both collection views behave consistently.
23. As a collector, I want the displayed cover reused when returning where supported, so that navigation remains continuous.
24. As a motion-sensitive collector, I want reduced-motion settings respected, so that navigation remains comfortable.
25. As a collector, I want graceful navigation when view transitions are unavailable, so that the feature does not block browsing.
26. As a collector, I want Edition Library, Wishlist, and three-dot controls in one row when space permits, so that they are easy to scan.
27. As a small-screen user, I want Edition actions to wrap accessibly, so that controls remain usable.
28. As a collector, I want the physical vinyl count shown once after its size, so that duplicated count text does not clutter Release cards.
29. As a collector, I want a count such as `(2LP)` only when the source identifies two LPs, so that other vinyl records are not misidentified.
30. As a collector, I want Album-group classification after the Format without a scope label, so that Release cards are concise.
31. As a collector, I want Europe and Worldwide shown instead of XE and XW, so that Release regions are understandable.
32. As a collector, I want to filter those regions by either name or original code, so that both familiar forms work.
33. As a collector, I want unknown region codes retained visibly, so that incomplete data is not guessed.
34. As a collector, I want Discogs Releases alongside MusicBrainz Releases, so that I can find pressings absent from either catalog.
35. As a collector, I want Discogs-only Releases usable in my collection, so that I can track a pressing without a MusicBrainz Release.
36. As a collector, I want unique Releases with sufficient matching evidence reconciled automatically, so that the same pressing is not unnecessarily duplicated.
37. As a collector, I want an unambiguous explicit catalog link used as strong match evidence, so that a match does not depend on inferred details alone.
38. As a collector, I want missing optional match fields tolerated, so that incomplete catalog data does not always prevent matching.
39. As a collector, I want conflicting match evidence to block heuristic matching, so that unrelated pressings are less likely to be combined.
40. As a collector, I want multiple eligible candidates left separate and flagged, so that an arbitrary pressing is not selected.
41. As a collector, I want saved Copies and Wishlist selections preserved during reconciliation, so that my collection history is not lost.
42. As a collector, I want conflicting Edition assignments flagged, so that my classifications are not silently replaced.
43. As a collector, I want changed or conflicting match evidence flagged, so that an uncertain association is not presented as confirmed.
44. As a collector, I want Discogs notes on Release cards, so that pressing details are visible while browsing.
45. As a collector, I want long notes expandable, so that Release lists remain scannable.
46. As a collector, I want Discogs Edition descriptors suggested, so that I can classify a Release without retyping available information.
47. As a collector, I want Format and Packaging distinct from Edition names, so that LP and gatefold are not mistaken for Editions.
48. As a collector, I want original Discogs format descriptions preserved, so that I can understand the source detail.
49. As a collector, I want the app to work when Discogs credentials are missing or Discogs fails, so that MusicBrainz and my collection remain usable.
50. As a collector, I want MusicBrainz, Discogs, and my corrections kept distinct, so that refreshes cannot silently erase my changes.
51. As a demo user, I want a large collection of real Albums with real catalog identities, so that I can evaluate realistic visuals.
52. As a demo user, I want varied genres, decades, Formats, and Edition characteristics, so that the demo represents diverse collections.
53. As a demo user, I want RAYE's _This Music May Contain Hope_ and Tom Misch's _Full Circle_ represented, so that the requested examples can be inspected.
54. As a demo user, I want real artwork and metadata loaded when available, so that cards resemble a real collection.
55. As a demo user, I want the seeded collection browsable without waiting for live catalog responses, so that slow or offline services do not block exploration.
56. As a demo user, I want demo data isolated from my real collection, so that experimenting cannot alter saved data.
57. As a maintainer, I want a representative list of real Albums and Releases for visual review, so that special Editions and Format edge cases can be checked consistently.

## Implementation Decisions

- Use the existing domain vocabulary: an Album is a musical work, an Edition
  is a version, a Release is a particular issuing, and Packaging describes
  physical presentation. A catalog number such as `BTG021LPX` is not a label.
  Keep source identities, locally grouped Editions, Copies, and Wishlist
  selections distinct.
- Show Artist images only when a verified relationship identifies the correct
  Artist and image rights permit the use. Do not select by name alone. Display
  required credits near the image, cache for offline use when permitted, and
  show a neutral placeholder when unavailable or unverified.
- Offer item-specific metadata tables through Artist, Album, Edition, and
  Release three-dot menus. Show available fields, their origins, and
  conflicting source values. Do not imply that a locally grouped Edition has
  its own MusicBrainz or Discogs identity. Remove ordinary inline source
  labels, including on Artist discographies, except required provider
  attribution and image credits.
- Preserve user-corrected values first, then prefer MusicBrainz over Discogs
  when both supply a field. Retain individual source values and origins,
  including unknown legacy provenance and locally inferred values. Missing or
  failed provider responses must not erase saved values or user corrections.
- Persist Artist and Album search result pages across restarts, preserving
  independent pagination and failure states. Reuse cached results for 24
  hours; then show stale results immediately while refreshing in the
  background. Provide manual refresh, honest offline, failed and incomplete
  states, 30-day expiration and removal of cached queries, and a clear
  action that does not affect the saved collection. Do not record a failed or
  incomplete page as a completed search.
- Repair Library-to-Album and Wishlist-to-Album cover view transitions,
  reusing the exact displayed image, including on return where supported.
  Grouped cards must not silently select a different Edition. Respect
  reduced motion and provide a clean fallback when transitions are unsupported.
- Place Edition Library, Wishlist, and three-dot actions in a horizontal row
  where space permits. Wrap gracefully on narrow screens while retaining
  accessible labels and touch targets.
- Show a single vinyl count after the size, such as `12-inch vinyl (2LP)`,
  only calling a record an LP when source data identifies it as one.
  Distinguish other known vinyl counts and omit unsupported totals. Display
  Album-group classification directly after Format without a scope label;
  avoid duplicate identical classifications while preserving their scope
  internally.
- Display `XE` as Europe and `XW` as Worldwide wherever Release regions
  appear, retaining original codes in data. Filtering accepts both the
  displayed name and original code. Show unknown codes without guessing.
- Provide optional Discogs discovery and enrichment alongside MusicBrainz,
  with server-side credentials, independent pagination, rate limiting,
  retries, freshness and failure states. Missing credentials or provider
  failures must not block MusicBrainz browsing or saved collection workflows.
  Retain Discogs-only Releases without fabricating MusicBrainz identities.
- Apply maximum staleness by each metadata field's source without changing the
  database schema or adding migrations for Discogs freshness: preserve the
  current MusicBrainz freshness behavior, allow Discogs API metadata to be at
  most six hours old, and never expire user-entered or user-corrected values.
  Keep Discogs response caching and freshness enforcement in the server-side
  Discogs API layer; an in-memory cache may retain a response for no more than
  six hours from fetch. Refresh expired entries on demand, never serve them or
  fall back to stale Discogs values when refresh fails, and never persist API
  response fields in the database. The six-hour application limit is a maximum
  age since fetch, not proof that the data is within six hours of Discogs'
  current properties.
- Use Discogs `GET /database/search` with `type=release` to discover candidate
  pressings, narrowing queries with available Album artist/title evidence.
  Treat search fields as incomplete hints and validate all provider responses.
  Fetch `GET /releases/{release_id}` for full Release detail before displaying
  or matching a candidate. The Release detail response is authoritative only
  as Discogs source data, not proof of a MusicBrainz match. Do not request
  marketplace currency or data. Search results are paginated (50 by default,
  at most 100 per page); follow the response's `Link`/pagination URLs. Search
  can retrieve only the first 10,000 matches, so narrow queries and report
  capped or failed searches as incomplete, never as exhaustive. Search for
  type `release`; do not treat a master or its representative Release as a
  particular pressing. `/masters/{master_id}/versions` is not required for
  the initial Release-discovery path.
- Resolve explicit MusicBrainz-to-Discogs Release links through the
  MusicBrainz Release URL relationships (`url-rels`), not a Discogs endpoint.
  Parse only recognized Discogs Release URLs, then use the Discogs Release
  detail endpoint to retrieve the linked source record. A successful lookup
  verifies that the Discogs ID exists, not that the cross-catalog relationship
  is correct; multiple links remain ambiguous.
- Authenticate every Discogs request server-side using the configured
  consumer credentials in the `Authorization: Discogs key=..., secret=...`
  header and a unique Discfolio `User-Agent`. Keep credentials out of URLs,
  logs, source control, and client bundles; use server runtime configuration
  and fail clearly when credentials are missing. Consumer credentials have
  succeeded for one public Artist search; verify Release search and detail
  access before enabling those paths. Request JSON and render notes as plain
  text; never trust provider text as HTML.
- Enforce one shared Discogs request limiter across the application, not one
  independent allowance per page or worker. The current docs state a general
  moving-window allowance of 60 requests per 60 seconds, with exceptions and
  possible future changes. Respect `X-Discogs-Ratelimit`,
  `X-Discogs-Ratelimit-Used`, and `X-Discogs-Ratelimit-Remaining`; throttle
  conservatively, adapt to returned limits, and never create extra credentials
  to bypass them. On 429, wait for the local moving-window budget to recover;
  use bounded retries for safe GETs only and do not immediately retry. Do not
  retry permanent authentication, permission, semantic-request, or missing
  entity errors. Interpret 404 in endpoint context, including the search
  result cap. Expose failed and incomplete provider states without marking
  them fresh or complete.
- Prefer an unambiguous explicit MusicBrainz-to-Discogs Release relationship;
  an explicit link is stronger evidence than differing descriptions. Preserve
  and display source disagreements in the metadata table. Multiple or
  conflicting explicit links remain ambiguous and must not be automatically
  selected.
- Without an unambiguous explicit link, automatically match only within the
  same Album when label and catalog number match and at least one of physical
  Format, country, release date, or barcode corroborates the match. Missing
  optional values do not prevent matching; populated conflicting values do.
  Normalize harmless case, whitespace, and catalog formatting without
  inventing values. Compatible partial dates do not conflict; multiple
  labels or barcodes match when their values overlap. Require a unique
  eligible candidate on both sides. Do not match on title and country alone
  or arbitrarily select among multiple eligible candidates.
- Automatically reconcile unique matches even when both records contain
  saved data. Atomically preserve every Copy, distinct Wishlist selection,
  added date, user correction, source value, and source identity; do not
  silently deduplicate Copies or discard Wishlist details. Preserve and flag
  incompatible Edition assignments for resolution rather than silently
  selecting an Edition. If both assignments cannot be retained, defer the
  conflicting merge until resolved.
- If an accepted association later gains conflicting or ambiguous evidence,
  flag it and stop presenting it as confirmed. Preserve saved associations
  and collection data instead of automatically splitting or deleting them.
- Parse Discogs format descriptions into Release characteristics and
  meaningful Edition suggestions without automatically creating or assigning
  an Edition. LP is a Format characteristic and gatefold is Packaging;
  Deluxe Edition and Limited Edition are possible Edition descriptors.
  Preserve original descriptions, including stereo and free text. Show
  Discogs notes as plain text on Release cards, initially truncated with an
  accessible expand control when long.
- Verify current Discogs API authentication, permitted storage, freshness,
  attribution and image conditions before relying on them. Do not assume
  indefinite offline storage of Discogs metadata is permitted. Preserve
  existing MusicBrainz and user-maintained offline workflows regardless of
  Discogs availability. Discogs artwork is outside this integration.
- The saved Discogs API terms state a six-hour comparison against current
  Discogs data and storage only as long as necessary; they do not establish an
  offline cache TTL or say whether a six-hour cache age measured from fetch is
  sufficient. Keep the application-side Discogs response cache in memory only
  and cap its lifetime at six hours from fetch, but do not claim this alone
  proves compliance with the terms' comparison to current Discogs data. To let
  users save a Discogs-only Release without changing the database schema, use
  the project assumption that public Discogs catalog entity IDs are stable and
  may be persisted in existing source-identity fields. This covers the catalog
  entity types Discfolio uses, including Artists, Labels, Masters, and
  Releases; re-fetch their metadata on demand. This is not a provider-confirmed
  guarantee and does not cover user-specific or marketplace identifiers. Never
  persist API response fields or promise offline Discogs metadata. Ticket 10
  must check for any explicit contradiction in the current terms and document
  the assumption and remaining risk. Preserve MusicBrainz and user-entered
  data if Discogs is unavailable.
- Subject to verification of current terms, show “Data provided by Discogs.”
  directly beside every displayed Discogs API value, linked to its specific
  Discogs page without `nofollow`. Also show the required prominent
  application notice: “This application uses Discogs’ API but is not
  affiliated with, sponsored or endorsed by Discogs. ‘Discogs’ is a trademark
  of Zink Media, LLC.” If applicable conditions cannot be verified or met,
  report the limitation explicitly rather than claiming compliance.
- Replace synthetic demo Albums with approximately 100 Library Albums and 50
  distinct Wishlist Albums with verified real catalog identities and varied
  genres, decades, Formats, and Edition characteristics. Include the two
  requested Albums after verifying their identities and Release details. Do
  not invent Release or Edition data to reach the target counts.
- Seed sufficient verified text for immediate offline demo browsing, using
  placeholders as needed; load permitted real metadata and artwork lazily
  subject to provider limits. Keep demo state isolated from real collection
  data. Document a smaller representative subset of the demo's real Albums
  and Releases for visual review of standard, limited, gatefold, and other
  relevant Format and Edition cases.
- Preserve existing collection and offline semantics, validate external data,
  apply schema changes through append-only migrations, and update directly
  affected user and architecture documentation.

## Testing Decisions

- A good test asserts externally observable behavior and user-visible
  outcomes, not internal implementation details. Prefer existing browser
  journeys as the highest practical seam, with controlled provider responses
  and isolated collection data rather than live services.
- Extend the existing Artist, collection, artwork-transition, Release
  browsing, Edition selection, and source-menu browser-test patterns. Cover
  correctly identified and missing Artist images, image credits, source
  visibility and metadata tables, expandable notes, responsive Edition
  actions, region names and filtering, and both directions of collection
  cover navigation. Verify reduced motion and unsupported-browser fallback.
- Use existing search API and database integration seams to test persistent
  Artist and Album search pages, restarts, the 24-hour stale boundary,
  background refresh, independent pagination and failures, offline reuse,
  30-day expiration, and clearing without affecting collection data.
- Use existing Release-discovery and collection integration seams with
  controlled MusicBrainz and Discogs responses. Exercise explicit links;
  label and catalog-number matches with corroboration; missing, conflicting,
  partial-date and multiple-value evidence; unique and ambiguous
  candidates; independent pagination, provider failures and retries.
- Cover Discogs API requests at a controlled HTTP seam: server-only consumer
  authentication and User-Agent, no credentials in URL/log/client output,
  missing credentials, query encoding, response validation, first-page
  pagination metadata, Release-detail enrichment, 10,000-result truncation,
  401/403/404/422/429/5xx handling, moving-window rate limiting, and bounded
  retry behavior. The default automated suite must not require live Discogs
  credentials or network access; keep any explicitly authorized live smoke
  check separate and never print credentials.
- Verify reconciliation with saved data on one or both sides, conflicting
  Edition assignments, later conflicting evidence and atomic failure. Check
  that Copies, Wishlist details, dates, source values and user corrections
  survive without silent deduplication or an implicit Edition choice.
- Test Discogs descriptor parsing, original text, notes, provenance,
  attribution, and permission-sensitive retention. Cover accurate LP and
  other vinyl counts, missing medium details, duplicate classification
  display, and region names and original codes.
- Validate the demo's catalog identities and seeded counts, isolation from
  real collection data, representative Formats and Editions, lazy loading,
  missing artwork and offline behavior. Use the documented real-Album subset
  for visual review; automated tests should not depend on live services.
- Check phone and desktop layouts, keyboard operation, accessible status and
  controls. Run applicable repository lint, formatting, type-check, tests,
  build and data-preservation checks.

## Out of Scope

- New ownership semantics, price discovery, accounts, a music player, or an
  unrelated catalog redesign.
- Automatically creating Editions from all Discogs format tags or assuming
  an LP or gatefold is an Edition.
- Arbitrarily merging ambiguous candidates, guessing missing catalog data, or
  silently resolving incompatible Edition assignments.
- Discogs artwork ingestion, unrelated image analysis, or sending images to an
  external analysis service.
- Creating implementation tickets or implementing this spec as part of
  publishing it.

## Further Notes

This spec extends [the collection catalog experience](../05-collection-catalog-experience/spec.md)
and supersedes its prohibitions on heuristic matching and its requirement to
confirm every merge of two saved records. Existing implementation tickets
based on those older decisions need reconciliation before implementation;
their claim and resolution statuses are unchanged.

Matching shared metadata does not prove that two catalog entries represent the
same pressing; the agreed unique-candidate heuristic is a deliberate usability
trade-off. See [Discogs catalog research](../../docs/research/discogs-catalog.md)
for source relationships and
[Discogs API integration research](../../docs/research/discogs-api/integration-reference.md)
for documented endpoints, authentication, rate limits, and the saved terms
assessment. Recheck current provider documentation and obtain clarification;
do not assume that offline Discogs retention is permitted until its current
conditions are verified.
