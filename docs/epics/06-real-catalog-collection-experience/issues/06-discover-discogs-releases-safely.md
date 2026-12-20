# 06: Discover Discogs Releases safely

**Type:** implementation

**What to build:** Add optional Discogs Release discovery beside MusicBrainz without disrupting browsing or collection workflows when credentials, requests, or provider limits fail.

**Blocked by:** None.

**Status:** resolved

- [ ] Authenticate server-side with the configured consumer credentials and a unique Discfolio User-Agent; keep secrets out of URLs, logs, source control, and client code.
- [ ] Search candidate pressings through `GET /database/search?type=release`, then fetch full source data with `GET /releases/{release_id}`; do not treat masters as individual pressings.
- [ ] Resolve explicit MusicBrainz-to-Discogs Release links through MusicBrainz `url-rels`, then fetch the linked Discogs Release; retain multiple links as ambiguous.
- [ ] Paginate each provider independently, respect Discogs' current 10,000-result search ceiling, and identify capped or failed searches as incomplete.
- [ ] Enforce a shared moving-window request limiter from the published limit and response headers; honor 429s and use bounded retries only for safe transient GET failures.
- [ ] Validate external responses and expose missing-credential, authentication, permission, not-found, malformed-response, rate-limit, timeout, and provider-failure states without blocking MusicBrainz or collection use.
- [ ] Apply source-specific maximum staleness at the API boundary: preserve current MusicBrainz behavior, allow Discogs metadata no more than six hours from fetch, and never expire user-entered or user-corrected values. Keep any Discogs response cache in memory only with a maximum six-hour lifetime, refresh expired entries on demand, never serve stale Discogs data, and do not add database schema or migration changes.
- [ ] Preserve and display MusicBrainz, Discogs, and user-corrected source values separately.
- [ ] Retain provider relationships and source identities, including explicit MusicBrainz-to-Discogs Release links.
- [ ] Keep MusicBrainz browsing and saved collection workflows usable without credentials or while Discogs fails.
- [ ] Do not persist Discogs API response fields or promise offline Discogs metadata. Re-fetch Discogs fields on demand for saved Releases; persist needed public catalog entity IDs in existing source-identity fields under the documented project assumption that IDs are stable and may be retained. Ticket 10 must report any explicit contradiction in the current terms.
- [ ] Display the required linked “Data provided by Discogs.” beside each Discogs value and the exact prominent application trademark notice when terms are verified.
- [ ] Do not ingest Discogs artwork, user data, or marketplace data.
- [ ] Add controlled provider tests for auth headers, query encoding, response validation, pagination, rate limits, retries, failures, explicit links, provenance, and missing credentials; keep live requests out of the default suite.

## Comments

- The Discogs developer documentation returned HTTP 403 on 2026-12-19, so
  current endpoint, authentication, and rate-limit requirements could not
  be verified. The published API terms still contain the six-hour freshness
  and storage restrictions described in the research. Do not assume those
  conditions are resolved; obtain current provider guidance before relying
  on the integration or retaining its data.
- On 2026-12-20, the integrated browser could inspect the current developer
  docs and the configured consumer credentials succeeded for one public
  Artist search (`Raye`). The endpoint, pagination, authentication, and
  rate-limit findings are captured in
  `docs/research/discogs-api/integration-reference.md`. This does not verify
  Release-search/detail access or resolve the terms' freshness, retention,
  offline-use, or commercial restrictions; ticket remains `needs-info`.
- After the approved breakdown, ticket 10 owns the unresolved terms and
  Release-access questions. Ticket 06 is now `ready-for-agent` but cannot start
  until ticket 10 and its other blockers are resolved; no existing issue IDs
  were renumbered.
- Epic 05 tickets 09–11 have been reconciled and resolved as superseded by
  tickets 06–08 here. No Discogs Release discovery, persistence, or
  reconciliation was integrated from Epic 05; ticket 10's verification gate
  remains in effect.
- On 2026-12-20, the project assumed public Discogs catalog entity IDs used by
  Discfolio (including Artist, Label, Master, and Release IDs) are stable and
  may be persisted in existing source-identity fields. This is not a
  provider-confirmed guarantee and excludes user-specific and marketplace
  identifiers; ticket 10 must record any explicit conflict with the current
  terms. API response fields remain transient.

## Answer

- Implemented server-only Discogs Release discovery and detail enrichment with
  controlled tests for authentication, validation, pagination, rate limits,
  retries, explicit links, provenance, and missing credentials.
- Integration commit: `1170469`.
- Follow-up review fixes are integrated at `5e57d9d`; targeted
  Release-discovery tests pass (20 tests).
- Provider Release access and terms remain subject to ticket 10's live
  verification boundary; no live credential request was performed.
- Context pointer: epic 06 map Decisions-so-far and ticket 10 terms findings.
