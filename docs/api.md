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
`/api/artists/{id}/albums`. When the discography is stored, the first answers
from the database with the Artist's details and `discography`: its `albums`, the
IDs of hidden Albums, whether it lost Albums that could not be read
(`lostAlbums`), and the milliseconds until it needs an update (`freshFor`, 0 for
an old one). Otherwise, and always with `refresh=1`, it asks MusicBrainz for the
Artist and answers with `load`, the ID of a new load. Pass that ID to the second
endpoint as `load` beside `offset`: the server keeps the pages it gets under it,
apart from every other load, and the last page stores the discography. A load
is kept in memory for 30 minutes after its last page; a later request gets
status 409, and the load has to start again. Pages asked for without `load` are
not stored.

When MusicBrainz got or lost an Album between two pages of a load, an Album can
be missing from them. The last page then has `changed` set and nothing is
stored, so a new load is needed for a complete discography. A load that began
before the stored one did is not stored either.

Both answers of `/api/artists/{id}` have the stored `description` of the Artist:
its `text`, and the `title` and `url` of its Wikipedia article, `null` when the
Artist has none, and no field when that is not known yet. With `descriptionDue`
set, as after `refresh=1`, ask `/api/artists/{id}/description` for it. That
endpoint asks Wikidata and Wikipedia only when it is due, stores the result and
answers with `description`, or with status 503 when a service failed, which
changes nothing that is stored.

## Isolated integration tests

`DISCFOLIO_MUSICBRAINZ_URL` can point to a controlled MusicBrainz-compatible API
root instead of the public service. `DISCFOLIO_ARTWORK_URL` similarly
overrides the Cover Art Archive root for saved-artwork requests.
`DISCFOLIO_WIKIDATA_URL`, `DISCFOLIO_COMMONS_URL` and `DISCFOLIO_WIKIPEDIA_URL`
override the roots of Wikidata, Wikimedia Commons and the English Wikipedia, whose
`w/api.php` below that root the loaders of Artist images and descriptions ask. With `DISCFOLIO_COMMONS_URL` set, image files may also come
from that origin.
