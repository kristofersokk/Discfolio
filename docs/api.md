# API

Album search accepts `GET /api/albums/search?q=artist+album` or separate
`artist` and `album` parameters. Its response contains `albums` and a
`nextOffset` for requesting another page. Requests are rate-limited together
within the application server process and retry transient throttling with
backoff. Other applications sharing the same public IP can still trigger
MusicBrainz throttling.

Artist search uses `GET /api/artists/search?q=name`; artist details and
discography pages use `/api/artists/{id}` and `/api/artists/{id}/albums`.

## Isolated integration tests

`DISCFOLIO_MUSICBRAINZ_URL` can point to a controlled MusicBrainz-compatible API
root instead of the public service. `DISCFOLIO_ARTWORK_URL` similarly
overrides the Cover Art Archive root for saved-artwork requests.
