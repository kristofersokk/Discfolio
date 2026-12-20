# API

The unified search sends the same query to both catalog endpoints:
`GET /api/artists/search?q=artist+album` and
`GET /api/albums/search?q=artist+album`. Each response contains its own results
and `nextOffset`; pagination and failures are independent. Album search also
accepts separate `artist` and `album` parameters for existing API clients.
Requests are rate-limited together within the application server process and
retry transient throttling with backoff. Other applications sharing the same
public IP can still trigger MusicBrainz throttling.
Successful pages are persisted independently by catalog type and offset.
Responses include `cacheState` (`live`, `fresh`, or `stale`) and `cachedAt`
when available. Cached pages remain fresh for 24 hours and expire after 30
days. Search interfaces refresh stale pages while keeping their cached results
visible; adding `refresh=1` requests an immediate update. Failed or incomplete
pages do not replace completed cache entries. `DELETE /api/search/cache`
clears these pages without changing Library or Wishlist data.

Artist details and discography pages use `/api/artists/{id}` and
`/api/artists/{id}/albums`.

`POST /api/albums/{id}/discogs-selections` accepts `releaseId` (a public
Discogs Release ID) and `list` (`library` or `wishlist`). It retains the ID
in the Release's existing source-identity field without persisting Discogs
metadata, creating a MusicBrainz identity, or automatically assigning an
Edition. `GET` on the same endpoint re-fetches selected Release details and
returns each selection's `releaseId`, optional fresh `release` details, and
availability `status`. The ID remains available when details cannot be
refreshed, and stale metadata is never returned. Responses are not stored by
HTTP caches.

## Isolated integration tests

`DISCFOLIO_MUSICBRAINZ_URL` can point to a controlled MusicBrainz-compatible API
root instead of the public service. `DISCFOLIO_ARTWORK_URL` similarly
overrides the Cover Art Archive root for saved-artwork requests.
