# 06: No size cap on downloaded demo covers

**Type:** follow-up

Found in the epic review (finding 7). `getImage` in `scripts/demo-artwork.mjs`
reads the whole body with `response.arrayBuffer()`. The app caps images at
5 MiB (`MAX_IMAGE_BYTES` in `src/catalog/artist-image.ts` and
`src/library/artwork.ts`). A larger cover is saved and served, the app then
rejects it, and it is never retried because the file exists. (Artist images
now come through `loadVerifiedArtistImage`, which already applies the cap.)

**Blocked by:** None.

**Status:** needs-triage

- [ ] Check `content-length` and stream with the same 5 MiB cap, counting
      anything larger as failed; optionally check the image's magic bytes.
