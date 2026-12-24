# 12: Treat other dropped list items as incomplete

**Type:** follow-up

Found while implementing
[08](./08-count-dropped-list-items-in-lenient-parsing.md). Lenient parsing
now reports dropped list items through `receivedCount`, and 08 uses it for
paging, discs, tracks and eligibility. Other lists still read a shorter list
as complete:

- **Release discovery.** A Release dropped from a Release browse page is not
  stored, but the page does not mark discovery incomplete, so the Album's
  Releases look fresh without it.
- **Labels and release events.** A dropped `label-info` or `release-events`
  item leaves a shorter list, which is stored as the Release's labels or
  release events and replaces a complete stored list.
- **Release Group releases.** Album search and the discography already treat
  a Release Group whose `releases` lost an item conservatively, but nothing
  says so; a test would keep it that way.

**Blocked by:** None.

**Status:** needs-triage

- [ ] Decide which of these should make the result unknown or incomplete.
- [ ] Use `receivedCount` there, with tests for each case.

## Comments

- 2026-12-25: Decided in the follow-up triage; replaced by [24/06](../../24-catalog-and-edition-correctness/issues/06-treat-dropped-list-items-as-incomplete.md), which resolves this issue.
