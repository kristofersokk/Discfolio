# 08: Refresh saved catalog metadata on request

**What to build:** Let the collector explicitly refresh a saved album's catalog information while preserving personal corrections and keeping the collection usable during failures.

**Blocked by:** 07: Cache artwork for saved albums.

**Status:** ready-for-agent

- [ ] Saved source metadata is refreshed only when the collector requests it; success, partial discovery and failures are clearly presented with retry where appropriate.
- [ ] Refresh updates available source information and artwork without overwriting manual edition names, release associations, user-supplied format evidence, owned formats or wishes.
- [ ] Saved data remains browsable and editable offline or after a failed refresh; failures do not appear as successful updates or erase locally saved data.
- [ ] Browser tests use controlled catalog and artwork responses to verify explicit refresh, persistence of corrections, incomplete or failed refresh and offline editing.
