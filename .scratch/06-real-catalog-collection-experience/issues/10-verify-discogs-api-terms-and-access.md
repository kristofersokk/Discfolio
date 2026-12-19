# 10: Verify Discogs API terms and access

**Type:** research

**What to build:** Establish a documented go/no-go for using Discogs Release data in Discfolio, including the unresolved terms and endpoint-access questions that gate Release discovery.

**Blocked by:** None (can start immediately).

**Status:** needs-info

- [ ] Check the current API Terms of Use and record its current revision date.
- [ ] Check whether the source-specific policy in the spec—current MusicBrainz
      behavior, a six-hour maximum age since fetch for Discogs API metadata,
      non-expiring user-entered metadata, and a non-persistent Discogs response
      cache—satisfies the current freshness and storage terms. Explicitly note
      that six hours since fetch does not itself prove the data is within six
      hours of Discogs' current properties.
- [ ] Record the project assumption that public Discogs catalog entity IDs used
      by Discfolio (including Artist, Label, Master, and Release IDs) are
      stable and may be persisted in existing source-identity fields. Check
      the current terms for any explicit contradiction; this assumption is not
      a provider-confirmed guarantee, excludes user-specific and marketplace
      identifiers, and does not permit persisting API response fields.
- [ ] Confirm the permitted commercial model and whether any application name,
      trademark, or attribution requirements apply beyond the terms already
      documented.
- [ ] Verify that the configured application credentials can access
      `GET /database/search?type=release` and `GET /releases/{release_id}`; keep
      any live check ephemeral and do not record or expose credentials.
- [ ] Record provider answers, unresolved points, and the resulting go/no-go
      constraints in the Discogs API research note.
- [ ] If the source-specific freshness policy is not clearly permitted, document
      the limitation and keep affected Discogs data display/persistence blocked
      rather than claiming compliance. If identifier retention remains
      ambiguous, document it as an assumption and risk rather than extending
      the assumption to API response fields.
