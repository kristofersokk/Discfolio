# Discogs IDs persisted, Discogs details held only in memory

The Discogs API terms say content may not be shown if it is more than six hours
older than Discogs' own data, and may not be stored longer than necessary. So
Discfolio never saves Discogs response fields. It holds them in an in-memory
server cache for at most six hours from fetch and fetches them again when
needed, never falling back to stale values. A six-hour age from fetch doesn't by
itself prove compliance. Discogs-only Releases save just their Discogs ID in the
provider-keyed `sourceIds` map, which was designed to hold one identity per
provider, so no schema change was needed. We accept that a Discogs-only Release
shows no Discogs metadata offline or when Discogs is down. Discogs only adds to
MusicBrainz, which stays the main catalog.

## Consequences

Saving Discogs catalog IDs relies on a project assumption, not a guarantee from
Discogs: catalog data is CC0 and its IDs are stable. If Discogs ever rules this
out, affected selections become Copies or wishes with an Edition and Format but
no specific Release, so the collection keeps everything you own or want.
