# 01: Download demo artwork on first start

**Type:** implementation

**What to build:** The demo downloads covers for every seeded Album and Release and portraits for the Artists it links to into a gitignored folder, in the background after it is ready, and its mock artwork services serve them. Offline it starts with placeholders and retries on the next start.

**Blocked by:** None

**Status:** resolved

- [x] Library, Wishlist, Album page and dialog show real covers in the demo after the download.
- [x] No downloaded image is tracked by git.
- [x] Offline start works; missing items are retried next start; existing files are reused.
- [x] The downloader is tested with a fake fetcher.

## Answer

- `scripts/demo-artwork.mjs`: `downloadDemoArtwork` (injectable fetcher; skips existing files, counts failures, never throws; writes via a `.part` file) and `artworkResponse` (the mock service's answer: image or 404). Images go to `.scratch/demo-artwork/{release-group,release,artist}/<id>.<ext>`, already gitignored.
- `scripts/demo-mode.mjs` serves `/artwork/` from it and starts the download in the background once the demo is ready. Items: Library and Wishlist Albums and Releases the fixtures mark as having art, plus the Artist the demo page links to (portrait via MusicBrainz, Wikidata P18, Commons `Special:FilePath?width=250`).
- Artist portraits: in demo mode `src/library/artist-image.ts` reads the portrait from the mock artwork service instead of Commons.
- Tests: `tests/demo-artwork.test.ts` (fake fetcher, no network).
- Demo check: a demo from this worktree downloaded 165 images (143 Album, 21 Release covers, 1 portrait; 8 unavailable at the source); the album, release and artist image routes returned real JPEGs. `git status` showed no images.
