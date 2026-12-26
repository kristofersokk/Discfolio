# 02: Accept CC0 and public-domain Artist images

**Type:** implementation

**What to build:** The decision for [17/09](../../17-demo-cover-art-and-demo-page/issues/09-accept-public-domain-artist-images.md). `loadVerifiedArtistImage` also accepts `CC0` (`https://creativecommons.org/publicdomain/zero/1.0/`) and public-domain images (`Public domain`, with a `creativecommons.org/publicdomain/` link or with no licence link). The caption shows the author when known, the licence name and the Commons file link, and links the licence only when there is a licence link. The caption schema and the cached image's stored licence link allow these, with a migration if the stored column requires a link. All other licences are still refused.

**Blocked by:** 01

**Status:** resolved

- [x] Tests with Commons fixtures for CC0, public domain with a link, public domain without a link, and a refused CC BY-NC image.
- [x] RAYE's Artist page shows `File:Raye8888.jpg` with its CC0 caption; screenshots at 1280 and 390 wide are attached to the Answer.

## Answer

`loadVerifiedArtistImage` accepts CC0 with its licence link, and `Public domain` with a `creativecommons.org/publicdomain/` link or none. Commons links CC0 as `http://creativecommons.org/publicdomain/zero/1.0/deed.en`, so the link is stored in the `https://…/1.0/` form. CC BY and CC BY-SA still need an author and their own link; every other licence, and a licence name with another licence's link, is refused.

`credit` and `licenseUrl` are null when there is no author or link, and the caption leaves those parts out. The baseline migration makes both columns of `cached_artist_images` nullable, so a local database made before this must be recreated. For CC0 and public-domain images, "Unknown author" and "Unknown" count as no author. Commons repeats such names in an element hidden with `display: none`, which the credit now leaves out for every licence. The demo's mock Commons leaves out a missing author or link.

RAYE's Artist page in the demo, with the image downloaded from Commons: [1280 wide](../screenshots/27-02/raye-cc0-caption-1280.png) and [390 wide](../screenshots/27-02/raye-cc0-caption-390.png).

Seen failing first: in `tests/artist-image.test.ts`, the CC0, public-domain and unknown-author tests (the images were refused) and the hidden-text test ("Unknown authorUnknown author"); in `tests/artist-image-route.test.ts`, storing an image without author or link (NOT NULL constraint); in `tests/artist-image-view.test.ts`, the caption's parts (separators and a link for missing parts); and the demo page app test (no CC0 image appeared). The refused CC BY-NC cases passed from the start, as they guard behavior that stays.
