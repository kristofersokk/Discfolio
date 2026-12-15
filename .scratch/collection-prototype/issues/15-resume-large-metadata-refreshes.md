# 15: Make large metadata refreshes resumable

**Status:** needs-triage

Refreshing an album currently processes every catalog page and associated
artwork source in one request. Large release groups or slow artwork services
can keep that request open for a long time; a client or proxy timeout may
prevent the collector from seeing its final status.

Consider bounded, resumable refresh batches with visible progress and retry,
while retaining the existing guarantees for personal corrections and cached
data.
