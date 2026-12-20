# 10: Verify Discogs API terms and access

**Type:** research

**What to build:** Establish a documented go/no-go for using Discogs Release data in Discfolio, including the unresolved terms and endpoint-access questions that gate Release discovery.

**Blocked by:** None (can start immediately).

**Status:** resolved

- [ ] Check the live API Terms of Use and record revision date and observed date.
- [ ] Recheck the terms on 2027-06-20, including freshness, storage, attribution,
      application disclaimer, image restrictions, and commercial-distribution
      clauses.
- [ ] Confirm the approved data boundary: no stale or offline Discogs API
      metadata, no API response fields in SQLite or migrations, a server-side
      in-memory cache no older than six hours, and no fallback after refresh
      failure or expiry.
- [ ] Record the project assumption that public Discogs catalog entity IDs
      (Artist, Label, Master, Release) are stable and may be persisted in
      existing source-identity fields. Exclude user-specific IDs, marketplace
      IDs, and API response fields. Record any explicit contradiction found in
      the current terms.
- [ ] Record that Discfolio is intentionally non-commercial and will be
      distributed as a self-hosted Docker/MIT-licensed application, not as a
      monetized service or resale of API access/data. Record the terms'
      unresolved distribution interpretation without claiming written approval.
- [ ] Document the configured-credential verification requirement for
      `GET /database/search?type=release` and `GET /releases/{release_id}`.
      Live credential access is not required to establish this research GO;
      implementation must keep it separate, read-only, and free of credential
      output or marketplace/user-data requests.
- [ ] Record endpoint statuses, pagination/rate-limit observations, attribution
      requirements, unresolved terms, and the resulting GO or NO-GO constraints
      in the Discogs API research note.
- [ ] If later implementation evidence establishes that Release search/detail
      access is unavailable, or a current term directly contradicts the
      approved live-only cache and identity assumptions, reopen this ticket
      and keep dependent implementation blocked.
- [ ] Preserve user-entered and user-corrected metadata independently from
      Discogs API fields; provider refresh may not expire or overwrite it.

## Comments

- 2026-12-20: current first-party terms and developer docs were rechecked.
  The terms' published revision date is 2025-05-27. They require rechecking
  after six months, on 2027-06-20.
- 2026-12-20: no provider outreach or legal-clarification request was approved.
  The ticket will use the current terms and developer documentation as published.
- 2026-12-20: approved policy is live-only Discogs metadata in a server-side
  in-memory cache capped at six hours, no stale/offline fallback, no database
  persistence or migration for API response fields, and independent permanent
  storage of user-entered metadata. Public catalog IDs remain a documented
  project assumption rather than provider-confirmed fact.
- 2026-12-20: the authorized read-only Release smoke check could not run because
  the runtime had no configured Discogs consumer credentials. Credential values
  were not read or recorded. This is a deferred live-verification step, not a
  blocker to documented implementation; Ticket 06 may implement controlled
  provider tests and perform a live smoke check only when credentials are
  supplied through runtime configuration.

## Answer

- GO for initial Discogs Release discovery and detail implementation under the
  approved non-commercial, live-only data boundary.
- The current terms remain at their 2025-05-27 revision and require a
  2027-06-20 recheck.
- API response fields remain transient; public catalog entity IDs are a
  documented stability assumption, and stale/offline Discogs API metadata must
  not be served.
- Live Release search/detail access will be verified in Ticket 06 when
  configured credentials are available. If it fails or later terms directly
  contradict the approved boundary, reopen this ticket.
