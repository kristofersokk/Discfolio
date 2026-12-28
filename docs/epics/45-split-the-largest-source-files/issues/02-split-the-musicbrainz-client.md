# 02: Split the MusicBrainz client

**Type:** implementation

**What to build:** Split `src/catalog/musicbrainz.ts` into modules with one purpose each. See the [spec](../spec.md).

**Blocked by:** None

**Status:** ready-for-agent

- [ ] Sending requests (queue, retries, validation), reading Releases and their media, Albums, and Artists with their discographies are in separate modules.
- [ ] Every request still goes through the one queue, which only the request module can reach.
- [ ] The existing tests pass with the same assertions.
- [ ] The Answer lists the new files with the purpose and line count of each.
