# 02: Accept CC0 and public-domain Artist images

**Type:** implementation

**What to build:** The decision for [17/09](../../17-demo-cover-art-and-demo-page/issues/09-accept-public-domain-artist-images.md). `loadVerifiedArtistImage` also accepts `CC0` (`https://creativecommons.org/publicdomain/zero/1.0/`) and public-domain images (`Public domain`, with a `creativecommons.org/publicdomain/` link or with no licence link). The caption shows the author when known, the licence name and the Commons file link, and links the licence only when there is a licence link. The caption schema and the cached image's stored licence link allow these, with a migration if the stored column requires a link. All other licences are still refused.

**Blocked by:** 01

**Status:** ready-for-agent

- [ ] Tests with Commons fixtures for CC0, public domain with a link, public domain without a link, and a refused CC BY-NC image.
- [ ] RAYE's Artist page shows `File:Raye8888.jpg` with its CC0 caption; screenshots at 1280 and 390 wide are attached to the Answer.
