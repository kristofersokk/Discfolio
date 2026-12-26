# 09: Artist images under CC0 or in the public domain are refused

**Type:** follow-up

Found while confirming the review fixes. `loadVerifiedArtistImage` accepts
only CC BY and CC BY-SA images. RAYE's only Wikidata image
(`File:Raye8888.jpg`) is CC0, so RAYE's Artist page shows the placeholder in
the app and in the demo, although a CC0 image needs no attribution at all.

**Blocked by:** None.

**Status:** resolved

- [ ] Decide whether to accept CC0 and public-domain images, and what the
      caption then shows (author when known, licence name, Commons link) given
      that the caption schema requires a `creativecommons.org/licenses/` link.

## Comments

- 2026-12-26: Decided in the follow-up triage; replaced by [27/02](../../27-artist-image-sources/issues/02-accept-cc0-and-public-domain-artist-images.md). Resolved at triage.
