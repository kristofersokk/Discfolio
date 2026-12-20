# 13: Triage unverified Artist IDs and live artwork

**Type:** follow-up

**What to investigate:** Ticket 11 review fixes confirmed remaining demo debt:
some fixture Artist IDs are still not independently verified, and the offline
demo cannot verify live release artwork without inventing image data.

**Blocked by:** None.

**Status:** needs-triage

## Findings to triage

- Several fixture Artist IDs come from imported source snapshots and are still
  missing independent verification evidence beyond current fixture-level
  assumptions.
- The offline demo intentionally returns 404 for release-group and release
  artwork requests to avoid presenting synthetic placeholder pixels as real
  catalog art.
- Because artwork is not mirrored and no live verification step exists in the
  demo workflow, the project cannot yet claim verified live cover-art
  availability for representative releases.
