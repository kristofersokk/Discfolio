# 10: Unique demo artwork temp files and weekly retries of missing covers

**Type:** implementation

**What to build:** The decision for [17/05](../../17-demo-cover-art-and-demo-page/issues/05-demo-artwork-temp-files-and-missing-covers.md). `scripts/demo-artwork.mjs` writes each download to a unique temp file (`${path}.${process.pid}.${random}.part`) and deletes stale `.part` files when a run starts. A dated `missing.json` beside the artwork remembers 404s, and each one is retried 7 days after it was last tried, not on every start.

**Blocked by:** None

**Status:** ready-for-agent

- [ ] Two runs downloading the same item at once both end with a complete file.
- [ ] A 404 is not fetched again within 7 days, and is fetched again after that.
- [ ] Stale `.part` files are removed when a run starts.
