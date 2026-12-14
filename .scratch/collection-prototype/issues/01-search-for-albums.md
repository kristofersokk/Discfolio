# 01: Search for albums

**What to build:** Find album-type releases in MusicBrainz and open a shared album detail view, with a responsive navigation shell that starts on Library.

**Blocked by:** None (can start immediately).

**Status:** resolved

- [x] Library, Wishlist, and Search are reachable from responsive sidebar navigation; Library is the starting page.
- [x] Album search accepts partial artist and album words together in either order, offers separate advanced fields, searches on Enter or after a one-second pause, and loads additional results on request.
- [x] Results show album title, artist, year and artwork when available; opening one shows its shared detail view. Distinct MusicBrainz release-group IDs remain distinct even when names match.
- [x] Results include album-type live albums, compilations, unofficial albums and bootlegs; exclude singles, EPs and groups known to contain only pseudo-releases. Unknown or incomplete release status is not treated as proof of pseudo-release-only status.
- [x] Older responses cannot replace results for the current query. Catalog failures and rate limits are clear and retryable; MusicBrainz identification and rate limits are respected independently of the typing debounce.
- [x] A browser-level test harness exercises the real application with isolated temporary SQLite and controllable MusicBrainz and artwork responses. Tests cover combined and advanced searches, timing, stale responses, pagination, eligibility, failures, retries and album navigation without live external services.

## Answer

- Implemented responsive navigation, MusicBrainz album search and shared album
  details, with direct Cover Art Archive artwork and retryable failures.
- Added Zod parsing for search input and album IDs, and a browser test harness
  using temporary storage and controlled catalog and artwork responses.
- `npm test` discovers tests automatically. Tests, lint, formatting, type
  checking, and the production build passed.

## Comments

- Initial work adds a MusicBrainz album-search API, process-wide throttling and
  backoff, and controlled endpoint tests. The navigation shell, search UI,
  artwork, shared album detail view, and browser-level harness remain to do.
