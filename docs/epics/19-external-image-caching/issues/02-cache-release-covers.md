# 02: Cache Release covers

**Type:** implementation

**What to build:** Release covers use content-hashed URLs cached for a week and the shared cache, and the Releases list keeps its rows across format changes, so switching formats, filtering, sorting, collapsing a group or reopening an exact Release picker shows covers without reloading them.

**Blocked by:** 01

**Status:** resolved

- [x] A browser test sees no new cover requests when switching formats or reopening a picker.
- [x] Route tests cover caching headers and stale hashes.
- [x] A refreshed cover replaces the old one.

## Answer

The Release artwork route now follows the Album pattern: a request without `v` redirects (307, `no-store`) to `?v=<sha256 of the image>`; a matching hash is served `public, max-age=604800, immutable`; a stale hash redirects to the current one; missing (404) and failed (503) are `no-store`. `ReleaseArtwork` keeps its blob URLs in the shared `imageCache` (key: route + `revision`), and `revision` is the Album's `artworkRevision`, so a refresh bypasses the cached cover. The Releases list no longer remounts its rows on a format change (`key={format}` removed). Browser test: `tests/releases-list-browser.test.ts`; route test: `tests/release-artwork.test.ts`.
