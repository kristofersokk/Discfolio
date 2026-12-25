# 17: Demo cover art and demo page — issue map

## Decisions-so-far

- The [spec](./spec.md) defines the scope.
- The tickets touch separate parts of the demo and can run in any order.
- 01: downloaded artwork lives in `.scratch/demo-artwork/`; `scripts/demo-artwork.mjs` downloads and serves it (see the ticket's Answer).
- 02: the mock catalog's Album search treats `(artist:x* OR releasegroup:x*)` as matching either field (see the ticket's Answer).
- 03: the demo page is two sections of linked cards (`DemoSection`, `DemoCard` in `src/app/demo/page.tsx`); see the ticket's Answer.
- Review fixes (ff16bc2, 980c6b8 and the commit that adds this note): the demo downloader gets Artist images through the app's `loadVerifiedArtistImage` and stores its JSON (real credit and licence), which the Artist page accepts through the shared `verifiedArtistImageSchema`; portraits cover every Artist the demo page links to (`demoPageArtistIds`); ticket 03's boxes are ticked. Confirming it showed that no Artist image ever verified against live Commons (non-text `extmetadata` values failed the parse; licence links without a trailing slash were refused); 980c6b8 fixes both. RAYE's only image is CC0, which the app refuses, so the demo's RAYE page keeps the placeholder and Tom Misch's page shows the portrait (follow-up 09). Out-of-scope review findings are follow-ups 04–08.

## Issue order

| Ticket                                                                                                                                 | Blocked by | Status       |
| -------------------------------------------------------------------------------------------------------------------------------------- | ---------- | ------------ |
| [01: Download demo artwork on first start](./issues/01-download-demo-artwork-on-first-start.md)                                        | None       | resolved     |
| [02: Find seeded Albums in demo search](./issues/02-find-seeded-albums-in-demo-search.md)                                              | None       | resolved     |
| [03: Rebuild the demo page from shared components](./issues/03-rebuild-the-demo-page-from-shared-components.md)                        | None       | resolved     |
| [04: Demo-only branch in the real app's Artist image path](./issues/04-demo-branch-in-the-artist-image-path.md)                        | None       | needs-triage |
| [05: Demo artwork downloads share one temp name and refetch missing covers](./issues/05-demo-artwork-temp-files-and-missing-covers.md) | None       | needs-triage |
| [06: No size cap on downloaded demo covers](./issues/06-cap-demo-artwork-download-size.md)                                             | None       | needs-triage |
| [07: Mock Album search misparses escaped parentheses](./issues/07-mock-search-escaped-parentheses.md)                                  | None       | needs-triage |
| [08: Demo page test locators and "shared components" wording](./issues/08-demo-page-test-locators-and-spec-wording.md)                 | None       | needs-triage |
| [09: Artist images under CC0 or in the public domain are refused](./issues/09-accept-public-domain-artist-images.md)                   | None       | needs-triage |
