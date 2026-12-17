# 02: Restore dependable Artist discography browsing

**Type:** implementation

**What to build:** Let collectors browse a predictable, searchable Artist discography and return to it without losing catalog progress or their place.

**Blocked by:** None (can start immediately).

**Status:** ready-for-agent

- [ ] Default to newest Album year first, with title tie-breaking and unknown years last; provide text filtering and title/year sorting in either year direction while more catalog pages load.
- [ ] Restore complete cached discographies and scroll position on return within the browsing session; resume incomplete discovery from saved progress instead of restarting it.
- [ ] Clearly distinguish complete, incomplete, failed, and saved-only results; provide deliberate refresh and preserve offline browsing.
- [ ] Show the current Artist's credit as text without a self-link while keeping collaborator credits navigable.
- [ ] Preserve keyboard and screen-reader operation, responsive layouts, and update directly conflicting discography guidance in project documentation.
- [ ] Add focused tests for ordering, filtering during loading, complete and incomplete revisits, refresh, saved-only results, and Artist-credit navigation.
