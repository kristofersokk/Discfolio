# API

The unified search sends the same query to both catalog endpoints:
`GET /api/artists/search?q=artist+album` and
`GET /api/albums/search?q=artist+album`. Each response contains its own results
and `nextOffset`; pagination and failures are independent. Album search also
accepts separate `artist` and `album` parameters for existing API clients.
Requests are rate-limited together within the application server process and
retry transient throttling with backoff. Other applications sharing the same
public IP can still trigger MusicBrainz throttling.
A search whose request the client cancels is not sent to MusicBrainz while it
waits for its turn, and not tried again after a busy answer. One that was
already sent finishes, and its page is saved.
Successful pages are persisted independently by catalog type and offset.
Responses include `cacheState` (`live`, `fresh`, or `stale`) and `cachedAt`
when available. Cached pages remain fresh for 24 hours and expire after 30
days. Search interfaces refresh stale pages while keeping their cached results
visible; adding `refresh=1` requests an immediate update. If that update fails,
the response is the cached page with `refreshFailed: true`, or the error when no
page is cached. Failed or incomplete pages do not replace completed cache
entries.

Artist details and discography pages use `/api/artists/{id}` and
`/api/artists/{id}/albums`.

## Isolated integration tests

`DISCFOLIO_MUSICBRAINZ_URL` can point to a controlled MusicBrainz-compatible API
root instead of the public service. `DISCFOLIO_ARTWORK_URL` similarly
overrides the Cover Art Archive root for saved-artwork requests.
`DISCFOLIO_WIKIDATA_URL` and `DISCFOLIO_COMMONS_URL` override the roots of
Wikidata and Wikimedia Commons, whose `w/api.php` below that root the Artist
image loader asks. With `DISCFOLIO_COMMONS_URL` set, image files may also come
from that origin.
