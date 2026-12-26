# 05: Demo artwork downloads share one temp name and refetch missing covers

**Type:** follow-up

Found in the epic review (finding 6). `scripts/demo-artwork.mjs` writes every
download to `${path}.part`. Two demos from the same checkout (or a demo plus
`npm run shot`) downloading the same item truncate and rewrite the same file;
one `rename` then fails (ENOENT, or EPERM on Windows) and counts as failed. A
killed process leaves `.part` files behind for good. Items with no cover at the
source (8 today) and other 404s are fetched again on every start, so the log
always says "8 unavailable (retried on the next start)".

**Blocked by:** None.

**Status:** resolved

- [ ] Use a unique temp name (`${path}.${process.pid}.${random}.part`) and
      delete stale `.part` files at the start of a run.
- [ ] Decide whether to remember 404s (for example a dated `missing.json`) so
      they are retried rarely, not on every start.

## Comments

- 2026-12-26: Decided in the follow-up triage; replaced by [26/10](../../26-tooling-and-test-hardening/issues/10-demo-artwork-temp-files-and-missing-covers.md). Resolved at triage.
