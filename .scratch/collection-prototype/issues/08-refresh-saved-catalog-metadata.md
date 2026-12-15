# 08: Refresh saved catalog metadata on request

**What to build:** Let the collector explicitly refresh a saved album's catalog information while preserving personal corrections and keeping the collection usable during failures.

**Blocked by:** 07: Cache artwork for saved albums.

**Status:** resolved

- [x] Saved source metadata is refreshed only when the collector requests it; success, partial discovery and failures are clearly presented with retry where appropriate.
- [x] Refresh updates available source information and artwork without overwriting manual edition names, release associations, user-supplied format evidence, owned formats or wishes.
- [x] Saved data remains browsable and editable offline or after a failed refresh; failures do not appear as successful updates or erase locally saved data.
- [x] Browser tests use controlled catalog and artwork responses to verify explicit refresh, persistence of corrections, incomplete or failed refresh and offline editing.

## Answer

- Added explicit catalog discovery and refresh, preserving personal corrections
  and cached data through partial responses, artwork failures, and outages.
- Verified the isolated Node/browser suite, lint, formatting, typechecking,
  keyboard operation, narrow-screen zoom, and control contrast. Both
  read-only Standards and Spec reviews were performed sequentially and their
  valid findings fixed. Production build and standalone deployment checks
  passed in isolated output. A screen-reader spot check remains outstanding.
- Recorded large-refresh responsiveness in [issue 15](./15-resume-large-metadata-refreshes.md).
- Recorded an intermittent browser timing assertion in [issue 16](./16-investigate-browser-rate-timing.md).
