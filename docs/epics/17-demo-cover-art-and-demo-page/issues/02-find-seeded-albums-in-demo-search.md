# 02: Find seeded Albums in demo search

**Type:** implementation

**What to build:** Searching the demo for an Album artist with seeded Albums, such as "Tom Misch", lists those Albums as well as the Artist.

**Blocked by:** None

**Status:** resolved

- [x] A browser test searches a seeded Album artist and finds their Album.

## Answer

- Cause: the app searches Albums with `(artist:tom* OR releasegroup:tom*) AND (…misch…)`, but the mock catalog required every `artist:` and `releasegroup:` term to match both fields, so "Tom Misch" matched no Album title.
- `searchPreviewReleaseGroups` in `src/demo-mode/fixtures.ts` now treats a parenthesised `OR` group as matching either the Album artist or the title, as MusicBrainz does.
- Test: `tests/demo-album-search-browser.test.ts` starts the demo (no artwork download, no network) and searches "Tom Misch" on the Search page; "Full Circle" appears in Album results.
