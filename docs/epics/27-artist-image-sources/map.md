# 27: Artist image sources — issue map

## Decisions-so-far

- The [spec](./spec.md) defines the scope.
- 02 waits for 01 because both change the Artist image loader.
- [01](./issues/01-run-the-real-artist-image-loader-in-demo-mode.md): The demo runs the real Artist image loader against mock MusicBrainz, Wikidata and Commons services; `DISCFOLIO_WIKIDATA_URL` and `DISCFOLIO_COMMONS_URL` override the service roots.
- [02](./issues/02-accept-cc0-and-public-domain-artist-images.md): CC0 and public-domain Artist images are accepted; their author and licence link may be missing, and the caption leaves out what is missing

## Issue order

| Ticket                                                                                                            | Blocked by | Status       |
| ----------------------------------------------------------------------------------------------------------------- | ---------- | ------------ |
| [01: Run the real Artist image loader in demo mode](./issues/01-run-the-real-artist-image-loader-in-demo-mode.md) | None       | resolved     |
| [02: Accept CC0 and public-domain Artist images](./issues/02-accept-cc0-and-public-domain-artist-images.md)       | 01         | resolved     |
| [03: Keep long Commons credits short](./issues/03-keep-long-commons-credits-short.md)                             | None       | needs-triage |
| [04: Decide on the PDM-owner licence name](./issues/04-decide-on-the-pdm-owner-licence-name.md)                   | None       | needs-triage |
