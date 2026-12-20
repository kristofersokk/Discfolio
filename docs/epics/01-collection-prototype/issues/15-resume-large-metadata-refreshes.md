# 15: Make large metadata refreshes resumable

**Status:** resolved

Refreshing an album currently processes every catalog page and associated
artwork source in one request. Large release groups or slow artwork services
can keep that request open for a long time; a client or proxy timeout may
prevent the collector from seeing its final status.

Consider bounded, resumable refresh batches with visible progress and retry,
while retaining the existing guarantees for personal corrections and cached
data.

## Answer

- Refresh now advances through bounded metadata, release, eligibility, and
  artwork batches, with visible progress and retry from the last completed
  batch. Refresh cursors are bound to the saved album and expire after removal
  or completion.
- Focused failure, retry, and browser tests and the full test suite passed;
  lint, formatting, typechecking, production build, and standalone validation
  passed.
