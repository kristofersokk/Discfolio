# 02: Save standard editions to Library

**What to build:** Save a found album's standard edition with owned formats and manage it from Library, including when MusicBrainz is unavailable.

**Blocked by:** 01: Search for albums.

**Status:** resolved

- [x] An album's single unnamed standard edition can be saved without selecting a release, with one or more owned formats chosen from vinyl/LP, CD, digital and cassette. Digital means owned or downloaded music, not streaming access alone.
- [x] Re-adding an edition updates its single Library entry and preserves existing owned formats; formats can be edited independently of catalog evidence, and removing the last owned format removes the entry.
- [x] Library groups saved editions by album, orders albums alphabetically by title, hides the standard-edition label and opens the shared detail view. Storage failures are reported rather than shown as successful saves.
- [x] Saved album metadata and identifiable album-level artist credits persist locally across restarts. Saved entries and their detail views remain browsable, editable and removable when MusicBrainz is unavailable.
- [x] Removing an album's final saved entry requires confirmation explaining that its locally stored album metadata and corrections will be deleted; cancellation preserves the entry and confirmation performs the cleanup.
- [x] Use the accepted SQLite and MikroORM architecture with a reviewed migration; preserve existing database behavior and verify standalone deployment. Browser and focused persistence tests cover restart, offline edits, duplicate additions, multiple formats, errors and final-entry removal.

## Answer

- Implemented local standard-edition Library management and offline album
  details, retaining album artist identities and confirming final removal.
- Added the reviewed SQLite migration, explicit Docker migration workflow, and
  focused persistence, browser, and production standalone verification.
