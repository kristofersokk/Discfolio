# Discogs as a catalog source

Researched: 2026-12-17; updated after checking MusicBrainz URL relationships.
This is research, not a decision.

## Summary

- Discogs could complement MusicBrainz with additional candidate Releases and
  physical-format information. A MusicBrainz Release can directly link to
  its corresponding Discogs release, whose ID can be extracted from the URL
  [W-mb-release][W-mb-url-style].
- Discogs' format descriptions include Reissue and Repress; nonstandard
  vinyl color can appear in free text. These are contributor-provided
  descriptions, not guaranteed complete or accurate data [W-format].
- Discogs' API terms impose attribution, freshness and storage requirements
  even though they describe catalog metadata as CC0. Their interaction with
  offline use needs clarification before relying on persisted Discogs
  metadata [W-terms].
- The current developer documentation was inaccessible during this research.
  Archived first-party client examples are historical evidence, not current
  API guarantees [W-client].

## Fit with Discfolio

The [new spec](../../.scratch/05-collection-catalog-experience/spec.md) defines an
Album as a MusicBrainz Album-type release group and an Edition as a local
grouping of Releases. It also requires offline behavior, preserved
corrections, and exact-Release artwork. The original proposal for image-based
vinyl-color inference has since been abandoned. The spec includes optional
Discogs discovery and enrichment, subject to verification of current technical
API requirements.

A Discogs release is a useful candidate for a physical issuing, while a
Discogs master groups versions [W-models]. Neither should automatically
become a Discfolio Edition or be assumed equivalent to a MusicBrainz release
group. A Discogs-only Release would require design work beyond enrichment:
the current catalog Release schema expects a UUID [R-schema]. Keep source
identities and matching evidence distinct, and let collectors inspect and
correct associations.

## Search and matching

**Correction:** the initial research overlooked MusicBrainz's release-level
Discogs relationship. MusicBrainz explicitly defines it as a link to the
Discogs page for the Release [W-mb-release]. Its URL guidelines require an
exact match, including version and format, and give the example of
[MusicBrainz Release `aff0622e-7bd3-4fb6-9ca3-0fa19dd2340b`](https://musicbrainz.org/release/aff0622e-7bd3-4fb6-9ca3-0fa19dd2340b)
linked to [Discogs release `3562468`](https://www.discogs.com/release/3562468)
[W-mb-url-style]. Thus, when such a link is present, extract the Discogs
release ID from its URL and use it as a direct, editor-provided cross-reference
rather than guessing from a barcode or title.

MusicBrainz's API supports `url-rels` on an entity lookup, returning
relationships in JSON when `fmt=json` is requested [W-mb-api]. For example:

```text
https://musicbrainz.org/ws/2/release/aff0622e-7bd3-4fb6-9ca3-0fa19dd2340b?inc=url-rels&fmt=json
```

Verified on 2026-12-17: this response contains Discogs URL resources for
release IDs `3562468` and `5762824`. The numeric ID in the URL is the Discogs
release ID; MusicBrainz's `url.id` is a different, MusicBrainz UUID. This
example also shows why callers must handle more than one relationship rather
than assume there is always exactly one. MusicBrainz reports such cases for
review and says that in most cases only one is correct [W-mb-multiple].
Treat multiple links as ambiguous: do not automatically match or enrich the
Release using any of them unless the ambiguity is resolved.

Select the Discogs relationship and parse a recognized Discogs **release**
URL, rather than confusing it with a release-group or master link. A
MusicBrainz release group has its own separate Discogs relationship
[W-mb-group]; a group-level link does not identify a specific pressing.
For example, [this API lookup](https://musicbrainz.org/ws/2/release/dc919562-19c7-42c8-961c-7ed5520f00bb?inc=url-rels%2Brelease-groups%2Brelease-group-level-rels&fmt=json)
returns Discogs release `249504` and, on its release group, Discogs master
`96559`.
Relationships are editor-provided and can be missing or incorrect, so this is
a strong explicit cross-reference, not a guarantee of complete or error-free
coverage. It also cannot directly match a Discogs-only Release that has no
MusicBrainz Release to link from. A missing link is not proof that no
corresponding Discogs entry exists.

The archived official client implements paginated `/database/search` over
artists, releases, masters and labels; its quickstart demonstrates text
queries and filters [W-client-search][W-quickstart]. Its models expose release
fields including formats, country, labels and tracks, and masters with
versions [W-models]. Confirm current parameters and responses before
implementation.

Identifiers are optional and can have multiple variants; different barcodes
or matrix numbers do not necessarily imply separate releases
[W-identifiers][W-general]. One historical Discogs master fixture contains
distinct releases sharing a catalog number, country and date [W-versions].
Where no direct link is available, use artist, title, barcode, label and
catalog number, format, country, date and runout as combined evidence, not a
single definitive key. Preserve the original values, and allow uncertain or
unmatched results. An artist-level Discogs relationship is not proof of an
individual Release match [W-mb-artist].

Discovery should paginate and report failures or incomplete results
independently for each source. Do not treat a master's representative Release
or cover as the exact cover of every version.

## Repress, format and color

Discogs format entries can contain a quantity, descriptions and free text.
The free text can specify nonstandard carrier color, but can also describe
packaging, sleeve or label color, weight and other details [W-format].
Displaying the original text as attributed source metadata is safer than
assuming every color word describes the vinyl. Any normalized color must be
supported by explicit source text; otherwise leave it unknown. Do not infer
vinyl color from images.

Reissue and Repress are distinct descriptors and can coexist [W-format].
Display the actual tags when supplied; missing tags do not establish that a
Release is an original pressing. Quantities also need format-aware handling:
an archived Discogs fixture identifies two 12-inch vinyl records, not
necessarily two LPs [W-release]. Discogs distinguishes an LP from a 12-inch
record [W-format].

## Authentication and operational constraints

The archived official client describes personal user tokens and
user-authorized OAuth, and sends a User-Agent [W-auth][W-client-search].
Credentials should remain server-side; authorization failure, pagination,
rate limiting and service unavailability should not break the MusicBrainz
workflow.

On 2026-12-17, unauthenticated requests with a User-Agent to a release and
database search returned HTTP 401. Responses reported a rate-limit value of
25, but this observation does not establish its time window or the
authenticated quota. The [developer documentation][W-developers] returned
HTTP 403 in this environment. Verify current endpoint requirements and
quotas using authorized access before implementation.

## Terms and offline behavior

Discogs' terms describe release metadata, identifiers and related catalog
data as CC0, but classify images, user data and marketplace data as
Restricted Data. Restricted Data has additional limitations, including
restrictions on commercial use and transfer [W-terms].

The API terms say Content may not be displayed if it is more than six hours
older than the information on Discogs' properties. Separately, they say it
may not be cached or stored longer than necessary to provide a service. This
is **not** stated as a simple six-hour TTL from retrieval, nor expressly
limited to Restricted Data. How this applies to unchanged data, offline
displays, retained identifiers and user-confirmed links is unclear [W-terms].

The terms require an application trademark disclaimer and “Data provided by
Discogs.” directly next to API data, linked to the relevant Discogs page
without `nofollow`. They also impose commercial-use restrictions [W-terms].
This is not legal advice.

## Recommendation

The spec now calls for Discogs metadata to use the existing local caching and
offline approach. The freshness and storage questions above remain unresolved;
this choice should not be read as a determination that it complies with the
API terms. Discogs artwork remains outside the integration's scope.

## Sources

- [R-schema] [`src/library/schemas.ts`](../../src/library/schemas.ts).
- [W-terms] [Discogs API Terms of Use](https://support.discogs.com/hc/en-us/articles/360009334593-API-Terms-of-Use).
- [W-format] [Discogs format guidelines](https://support.discogs.com/hc/en-us/articles/360005006654-Database-Guidelines-6-Format).
- [W-identifiers] [Discogs barcode and identifier guidelines](https://support.discogs.com/hc/en-us/articles/360005054893-Database-Guidelines-5-Barcodes-Identifiers).
- [W-general] [Discogs general database guidelines](https://support.discogs.com/hc/en-us/articles/360005006334-Database-Guidelines-1-General-Rules).
- [W-client] [Archived official Discogs client](https://github.com/discogs/discogs_client).
- [W-client-search] [Archived client search implementation](https://github.com/discogs/discogs_client/blob/c159195a43ceb3def5a9be2acce43bbad71a2e32/discogs_client/client.py#L92-L155).
- [W-models] [Archived client release and master models](https://github.com/discogs/discogs_client/blob/c159195a43ceb3def5a9be2acce43bbad71a2e32/discogs_client/models.py#L463-L515).
- [W-quickstart] [Archived client quickstart](https://github.com/discogs/discogs_client/blob/c159195a43ceb3def5a9be2acce43bbad71a2e32/docs/quickstart.md).
- [W-auth] [Archived client authentication](https://github.com/discogs/discogs_client/blob/c159195a43ceb3def5a9be2acce43bbad71a2e32/docs/authentication.md).
- [W-versions] [Archived master versions fixture](https://github.com/discogs/discogs_client/blob/c159195a43ceb3def5a9be2acce43bbad71a2e32/discogs_client/tests/res/masters/4242/versions_per_page%3D50%26page%3D1.json).
- [W-release] [Archived release fixture](https://github.com/discogs/discogs_client/blob/c159195a43ceb3def5a9be2acce43bbad71a2e32/discogs_client/tests/res/releases/1.json).
- [W-mb-release] [MusicBrainz Release–Discogs relationship](https://musicbrainz.org/relationship/4a78823c-1c53-4176-a5f3-58026c76f2bc).
- [W-mb-group] [MusicBrainz release-group–Discogs relationship](https://musicbrainz.org/relationship/99e550f3-5ab4-3110-b5b9-fe01d970b126).
- [W-mb-url-style] [MusicBrainz URL relationship guidelines](https://musicbrainz.org/doc/Style/Relationships/URLs).
- [W-mb-api] [MusicBrainz API: lookups and relationships](https://musicbrainz.org/doc/MusicBrainz_API#Relationships).
- [W-mb-multiple] [MusicBrainz report on Releases with multiple Discogs links](https://github.com/metabrainz/musicbrainz-server/blob/4ce1fbd44e5c35a605a66fb9063833d5cff817b7/root/report/MultipleDiscogsLinks.js#L23-L32).
- [W-mb-artist] [MusicBrainz Discogs artist relationship](https://musicbrainz.org/relationship/04a5b104-a4c2-4bac-99a1-7b837c37d9e4).
- [W-developers] [Discogs developer documentation](https://www.discogs.com/developers/).
