# 02: Restore dependable Artist discography browsing

**Type:** implementation

**What to build:** Let collectors browse a predictable, searchable Artist discography and return to it without losing catalog progress or their place.

**Blocked by:** None (can start immediately).

**Status:** resolved

- [x] Default to newest Album year first, with title tie-breaking and unknown years last; provide text filtering and title/year sorting in either year direction while more catalog pages load.
- [x] Restore complete cached discographies and scroll position on return within the browsing session; resume incomplete discovery from saved progress instead of restarting it.
- [x] Clearly distinguish complete, incomplete, failed, and saved-only results; provide deliberate refresh and preserve offline browsing.
- [x] Show the current Artist's credit as text without a self-link while keeping collaborator credits navigable.
- [x] Preserve keyboard and screen-reader operation, responsive layouts, and update directly conflicting discography guidance in project documentation.
- [x] Add focused tests for ordering, filtering during loading, complete and incomplete revisits, refresh, saved-only results, and Artist-credit navigation.

## Answer

Implemented in commits `27506fd` and `6d14ecb`: Artist discographies now support predictable sorting and filtering, cache complete results and resume incomplete discovery on return, preserve saved albums when a collection request fails, and provide clearer refresh/offline states. Focused utility and browser tests cover ordering, filtering, retries, saved-only albums, Artist credits, return navigation, and cache retention. The latest integration branch was merged in `6d97414`.
