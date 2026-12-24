# 06: Treat dropped list items as incomplete

**Type:** implementation

**What to build:** The decisions for [10/12](../../10-generated-musicbrainz-schemas-and-release-metadata/issues/12-treat-other-dropped-list-items-as-incomplete.md), using `receivedCount` from lenient parsing. A Release dropped from a Release browse page marks discovery incomplete. A `label-info` or `release-events` list with dropped items does not replace a complete stored list. Add a test that pins the existing conservative handling of a Release Group whose `releases` lost an item, in Album search and the discography. Resolve 10/12 with this ticket.

**Blocked by:** 03

**Status:** ready-for-agent

- [ ] A test for each of the three cases.
- [ ] 10/12 is resolved.
