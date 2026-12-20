# Discogs API integration reference

Observed in the Discogs developer documentation on 2026-12-20 using the
integrated browser. This note captures the first-party API details relevant to
Discfolio's optional Release discovery and enrichment. Recheck the live docs
and terms before implementation; this is research, not a provider agreement or
legal advice.

## Scope and endpoints

Discogs describes its API as a REST interface that returns JSON for database
objects including Releases, Artists, and Labels. Discfolio needs read-only
Release discovery, not marketplace, collection, wantlist, or write operations.
[Developer docs home](https://www.discogs.com/developers)

### Search for candidate Releases

Use `GET https://api.discogs.com/database/search` with `type=release` and
query parameters:

- `q` for a broad query, or the corresponding fields such as `artist`,
  `release_title`, `label`, `country`, `year`, `format`, `catno`, and `barcode`
  to narrow it.
- `page` and `per_page` for pagination. Other documented query fields include
  `credit`, `anv`, `genre`, `style`, `track`, `submitter`, `contributor`,
  `sort`, and `sort_order`.

The `release_title` parameter can match masters, artists, and labels as well
as Releases; specify `type=release` to restrict the result type. Only the first
10,000 search results can be retrieved: `pagination.items` can show the full
match count, but `pagination.pages` stops at that limit and a later page
returns 404. Narrow searches rather than interpreting this as a complete
catalog scan. `title` is also supported and searches titles without the
artist, so combine it with `artist` when needed. The documented sort default
is relevance (`score`) descending; invalid sort values are ignored.

The search example response contains a `results` array with fields such as
numeric `id`, `type`, `resource_url`, relative `uri`, `label`, and `format`.
Optional data like barcodes appears only in some examples. Treat the response
example as illustrative, not as a required-field schema.

Source: [Database / Search](https://www.discogs.com/developers#page:database,header:database-search),
[GET Search details](https://www.discogs.com/developers#page:database,header:database-search-get).

### Enrich one Release

Use `GET https://api.discogs.com/releases/{release_id}` for details about a
specific issuing. The docs describe a Release as a particular physical or
digital object issued by one or more Artists. The response example includes
fields useful here, such as Release ID, title, artists, labels and catalog
numbers, country, release date, formats and quantities, identifiers, notes,
master ID, and the Discogs page URI. Treat fields as optional and validate
responses; examples do not guarantee that each Release has every field. The
example encodes `formats[].qty` as a string, `formats[].descriptions` as an
array, `labels[].catno` as the catalog number, and identifiers as
`identifiers[].type` plus `identifiers[].value`. The optional `curr_abbr`
parameter selects marketplace-data currency; it is not needed for Discfolio's
catalog enrichment. A missing Release has a documented 404 response.

Source: [Database / Release](https://www.discogs.com/developers#page:database,header:database-release).

### Optional master-version listing

Search can return masters as well as Releases. If a workflow needs the
versions associated with a master, the documented read endpoint is
`GET https://api.discogs.com/masters/{master_id}/versions`, with pagination
and optional `format`, `label`, `released`, `country`, `sort`, and
`sort_order` filters. The `sort` choices are `released`, `title`, `format`,
`label`, `catno`, and `country`; `sort_order` accepts `asc` or `desc`. Here
`released` filters by release year. The response example uses a `versions`
array, whose `format` and `label` fields are scalar values, unlike the arrays
shown in search-result examples. An unknown master has a documented 404.
A master groups related Releases; do not treat its representative/main
Release as the exact pressing selected by a collector.

Source: [Database / Master Release Versions](https://www.discogs.com/developers#page:database,header:database-master-release-versions),
[GET Master Release Versions details](https://www.discogs.com/developers#page:database,header:database-master-release-versions-get).

### MusicBrainz explicit links

Discogs is not the source of the MusicBrainz-to-Discogs relationship. Fetch
MusicBrainz Release URL relationships with
`GET https://musicbrainz.org/ws/2/release/{mbid}?inc=url-rels&fmt=json` and
parse only a recognized Discogs Release URL. Then use the numeric Release ID
with Discogs' Release-detail endpoint; a successful lookup verifies that the
Discogs ID resolves, not that the MusicBrainz relationship is correct.
Multiple or conflicting links are ambiguous, not permission to choose the
first.
The existing [catalog research](../discogs-catalog.md#search-and-matching)
documents verified examples and the distinction between Release and
release-group/master links.

## Authentication and request identity

Every API request must be authenticated and include a unique identifying
`User-Agent`. Discogs documents:

- A consumer key and secret for third-party applications. A key/secret pair
  authenticates the application, not an individual user.
- A personal access token for the token owner's account.
- OAuth 1.0a for acting on behalf of an authorizing user, using the request
  token URL `https://api.discogs.com/oauth/request_token`, authorization URL
  `https://www.discogs.com/oauth/authorize`, and access token URL
  `https://api.discogs.com/oauth/access_token`.

The developer docs describe the Search endpoint as requiring authentication
"as any user," while the Authentication page says the consumer key/secret
does not identify a user. On 2026-12-20, one live `type=artist` search for
`Raye` succeeded using the configured consumer key and secret in the
`Authorization` header. It returned 433 matches across 9 pages; the leading
result was `Raye (3)` (Discogs artist ID `1410750`). This verifies that these
application credentials currently work for public artist search; it does not
grant access to user-specific resources or establish that all endpoints accept
the same auth form. No OAuth user flow is part of the current Discfolio spec.
The credential values were not inspected, logged, or recorded.

The docs show credentials in query parameters as well as an `Authorization`
header. For an application, keep credentials server-side and use request
headers rather than query strings, which can be captured in URLs and logs.
Never commit, expose, or inspect credential values. The application must
provide a distinctive User-Agent identifying Discfolio; do not copy the
documentation's examples verbatim.

Sources: [Authentication](https://www.discogs.com/developers#page:authentication),
[OAuth Flow](https://www.discogs.com/developers#page:authentication,header:authentication-oauth-flow),
[Database / Search](https://www.discogs.com/developers#page:database,header:database-search),
[General Information](https://www.discogs.com/developers#page:home).

## Pagination, rate limits, and errors

- Collection endpoints default to 50 items per page and permit up to 100 via
  `page` and `per_page`. Responses include a `Link` header and a JSON
  `pagination` object with page counts and URLs. Follow provider-supplied
  `next` URLs and track each source's page completion independently.
- Discfolio Release search requests 50 items per page by default and never
  exceeds the documented 100-item maximum.
- The docs currently state a general limit of 60 requests per minute, with
  exceptions, tracked as a moving 60-second window. They may change this limit.
  Read `X-Discogs-Ratelimit`, `X-Discogs-Ratelimit-Used`, and
  `X-Discogs-Ratelimit-Remaining`; throttle locally and account for shared
  application traffic.
- On HTTP 429, the docs say to wait for the rate-limit window to reset and
  throttle locally. They do not specify a retry count/backoff schedule.
  Implement bounded retries only where safe, honor response headers, and
  surface exhausted retries and incomplete pages without marking discovery
  complete. Treat authentication/permission and not-found responses
  explicitly; do not retry permanent 4xx errors as if transient. The FAQ
  describes 401 as authentication required, 403 as permission denied, 422 as
  a semantically invalid request, and 500 as a server error. A 404 is
  endpoint-specific: it can mean a missing Release/master or a search page
  beyond the 10,000-result retrieval limit.

Sources: [Pagination](https://www.discogs.com/developers#page:home,header:home-pagination),
[Rate Limiting](https://www.discogs.com/developers#page:home,header:home-rate-limiting),
[FAQ / HTTP responses](https://www.discogs.com/developers#page:home,header:home-faq).

## Text formats and content

For endpoints with formatted text, the docs support these `Accept` media
types:

- `application/vnd.discogs.v2.html+json`
- `application/vnd.discogs.v2.plaintext+json`
- `application/vnd.discogs.v2.discogs+json` (documented default)

For Release notes displayed in Discfolio, prefer plaintext or safely render
text as text; do not inject returned markup as trusted HTML. Preserve the
original source description separately from parsed characteristics.

Source: [Media Types](https://www.discogs.com/developers#page:home,header:home-media-types).

## Terms, storage, and attribution

The supplied [saved API Terms of Use](./API%20Terms%20of%20Use%20%E2%80%93%20Discogs.html)
states “Last Updated: May 27th, 2025” and was marked reviewed May 28, 2025.
Check the [current online terms](https://support.discogs.com/hc/en-us/articles/360009334593-API-Terms-of-Use)
before relying on this snapshot.

The live terms were rechecked on 2026-12-20 and retain the 2025-05-27
revision date. The next scheduled recheck is 2027-06-20. It will cover the
API Terms, developer docs, Release search/detail access, freshness, storage,
attribution, images, and commercial-distribution clauses.

### Data categories and restrictions

The terms identify Release titles, notes, dates, formats, track listings,
barcodes and other identifiers, credits, versions, third-party links, Artist
names/notes/associated Releases, and Label/producer/manufacturer/distributor
information as CC0 Data. They classify Discogs user data, marketplace data,
and images as Restricted Data. The terms give images a Restricted Data
classification even though they describe circumstances in which contributors
may submit images to Discogs; do not infer that API image URLs are free for
Discfolio to reuse.

Restricted Data is licensed on a limited, personal, non-sublicensable,
non-transferable, non-exclusive, revocable basis. The terms prohibit
transferring Restricted Data to third parties, using it commercially, or
using it in ways that violate rights or policies. Avoid user/marketplace data,
and keep Discogs artwork out of this integration.

The terms also prohibit bypassing technical limits/rate limits, using
undocumented API features, and automated scraping inconsistent with the
terms. They allow Discogs to restrict data fields per application.

### Freshness, storage, and offline behavior

Discogs states that Content may not be displayed if it is more than six hours
older than the information on Discogs' properties, and may not be cached or
stored longer than necessary to provide a service to the application's users.
This is not worded as a simple six-hour TTL from retrieval. It does not
explain how to assess freshness while offline or whether long-lived identifiers,
user-confirmed links, or persisted CC0 fields may be retained.

**Project risk:** Discfolio's planned persistent collection and offline
workflows may retain provider data beyond what Discogs considers necessary,
and offline use cannot establish that the six-hour comparison is satisfied.
These conditions may conflict with the planned Discogs enrichment/offline
experience. Do not ship persistent Discogs metadata or promise offline
availability until Discogs clarifies the permitted retention and display
model in writing. This concern applies even though listed catalog fields are
called CC0 Data; the terms separately impose freshness and storage rules on
Content.

**Discfolio policy decision (2026-12-20):** preserve the existing
MusicBrainz freshness behavior, cap Discogs API metadata age at six hours
since fetch, and do not expire user-entered or user-corrected metadata. Keep
Discogs response caching in memory only, with a maximum six-hour lifetime,
and enforce freshness in the server-side Discogs API layer; add no database
schema or migration changes. Save a Discogs-only collection selection using
the Release ID in the existing source-identity field, then re-fetch its
metadata on demand; do not persist API response fields or serve expired/stale
Discogs values, including as a fallback when refresh fails. The six-hour
application limit is not equivalent to the terms' comparison against
Discogs' current properties.

**Project assumption:** Public Discogs catalog entity IDs used by Discfolio,
including Artist, Label, Master, and Release IDs, are stable and may be
persisted in existing source-identity fields. This is not a provider-confirmed
guarantee or legal interpretation. Ticket 10 must check the current terms for
any explicit contradiction and record the remaining risk. This assumption
excludes user-specific and marketplace identifiers and does not permit
persisting API response fields or offline Discogs metadata.

### Attribution and application disclaimer

The terms require the following notice prominently on the application and
other public-facing use of Discogs API data (they permit including it in
terms or usage documentation):

> This application uses Discogs’ API but is not affiliated with, sponsored or
> endorsed by Discogs. ‘Discogs’ is a trademark of Zink Media, LLC.

They additionally require “Data provided by Discogs.” directly beside each
use of Discogs data, linked to the Discogs page containing that data. The link
must not use a mechanism such as `nofollow` that prevents passing search
ranking credit.

**Current implementation check:** the [root layout](../../../src/app/layout.tsx)
has a generic trademark/non-affiliation footer, but it does not contain the
required exact disclaimer (it omits the API reference, sponsorship wording,
and Zink Media, LLC). No exact disclaimer was found in the checked user-guide
text. The [Discogs attribution component](../../../src/app/discogs-attribution.tsx)
does render the required adjacent attribution with a Discogs link when a
valid source URL is available, and does not add `nofollow`. If Discogs data is
displayed without a valid source URL, it renders a “Source page unavailable”
message instead of the required link; that state cannot satisfy the stated
attribution condition. The API integration is ready for implementation in
[ticket 06](../../../.scratch/06-real-catalog-collection-experience/issues/06-discover-discogs-releases-safely.md).

### Commercial, operational, and legal terms

The terms say commercial API use is generally permitted but Discogs may
prohibit it in its discretion. Examples of prohibited commercial uses include
selling or giving away the API/data/access, charging users for an integration
Discogs offers free without written permission, or using it to drive traffic
to non-Discogs services. Restricted Data has stricter non-commercial terms.
If Discfolio is commercialized, monetized, or distributes API data, obtain
Discogs' written guidance before proceeding.

Discogs may revise the terms (continued use accepts revisions), modify or
discontinue the API/data without notice, charge for access in the future, or
terminate access at any time without prior notice. The terms disclaim
availability, accuracy, and non-infringement warranties; broadly limit
liability; and require the API user to indemnify Discogs for certain third
party claims. Oregon law and courts in Washington County, Oregon are specified
for disputes. These clauses make provider availability, data accuracy, and
downstream rights the application's responsibility; they support graceful
provider-failure handling and prohibit treating API results as verified facts.

Source: [API Terms of Use](https://support.discogs.com/hc/en-us/articles/360009334593-API-Terms-of-Use)
and the supplied [saved terms snapshot](./API%20Terms%20of%20Use%20%E2%80%93%20Discogs.html).

### Release endpoint smoke check

On 2026-12-20, an authorized read-only smoke check was attempted for
`GET /database/search?type=release` and `GET /releases/{release_id}`. The
runtime had no configured consumer credentials, so neither endpoint was called.
No credential values were read or recorded. The Release-access result remains
unverified until credentials are supplied through server-side runtime
configuration.

## How future agents should reference this API

1. Open [Discogs API Documentation](https://www.discogs.com/developers) in the
   integrated browser. If a plain HTTP fetch returns 403, try the interactive
   browser before concluding the docs are unavailable.
2. Use the documentation's left navigation or direct anchors for **Home /
   General Information**, **Rate Limiting**, **Pagination**, **Media Types**,
   **FAQ**, **Authentication**, **Database / Search**, **Database / Release**,
   and **Database / Master Release Versions**. The links cited above point to
   those sections.
3. Check the current API Terms of Use separately and record its “Last
   Updated” date. Compare its display, storage, attribution, image, and
   commercial-use conditions with the intended behavior.
4. Record the date observed, first-party section links, any changed limits or
   fields, and unresolved contradictions in this note. Distinguish documented
   guarantees from example payload fields and local retry policy.
5. Do not make authenticated calls as part of documentation research. Never
   read or open `.env` files. For a live request explicitly authorized by the
   user, use credentials only through server-side runtime configuration,
   without logging, exposing, or placing them in URLs or client code.
