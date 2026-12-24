# 01: Download demo artwork on first start

**Type:** implementation

**What to build:** The demo downloads covers for every seeded Album and Release and portraits for the Artists it links to into a gitignored folder, in the background after it is ready, and its mock artwork services serve them. Offline it starts with placeholders and retries on the next start.

**Blocked by:** None

**Status:** ready-for-agent

- [ ] Library, Wishlist, Album page and dialog show real covers in the demo after the download.
- [ ] No downloaded image is tracked by git.
- [ ] Offline start works; missing items are retried next start; existing files are reused.
- [ ] The downloader is tested with a fake fetcher.
