# 27: Artist image sources

Status: ready-for-agent

## Problem Statement

Artist images under CC0 or in the public domain are refused, because the loader accepts only CC BY and CC BY-SA. RAYE's only Wikidata image is CC0, so RAYE's Artist page shows the placeholder, although a CC0 image needs no attribution at all. In demo mode, `getArtistImage` branches on `DISCFOLIO_DEMO_MODE` and asks the mock artwork service directly. That puts demo code inside a production module, while the rest of the demo points the real code at mock services.

## Solution

The demo serves mock MusicBrainz relationships, Wikidata and Commons endpoints, and the real loader runs against them unchanged, so the demo branch can go. The loader also accepts CC0 and public-domain images, credited with the author when known, the licence name and the Commons file link.

## User Stories

1. As the user, I want Artists whose only image is CC0 or in the public domain to show it, so that fewer Artist pages show a placeholder.
2. As the user, I want every Artist image credited with its author when known, its licence and a link to its Commons file, so that I know where it came from.
3. As the user, I want images under other licences (such as CC BY-NC) still refused, so that the app shows only freely licensed images.
4. As a developer, I want demo mode to run the real Artist image loader against mock services, so that the demo tests the code the app runs and no production module branches on demo mode.

## Implementation Decisions

- 01:
    - The demo's mock services answer the MusicBrainz URL relationships, Wikidata `wbgetclaims` and Commons `imageinfo` requests that `loadVerifiedArtistImage` makes.
    - The Wikidata and Commons base URLs become configurable, as `DISCFOLIO_ARTWORK_URL` already is for artwork. The host checks in `src/catalog/artist-image.ts` accept the configured hosts.
    - The `DISCFOLIO_DEMO_MODE` branch in `src/library/artist-image.ts` is removed (17/04).
- 02:
    - `loadVerifiedArtistImage` also accepts `CC0` (`https://creativecommons.org/publicdomain/zero/1.0/`) and public-domain images (`Public domain`, with a `creativecommons.org/publicdomain/` link or with no licence link).
    - The caption shows the author when known, the licence name and the Commons file link, and links the licence only when there is a licence link.
    - The caption schema and the cached image's stored licence link allow these, with a migration if the stored column requires a link. All other licences are still refused (17/09).

## Testing Decisions

- 01 is tested by the demo's Artist pages showing images that came through `loadVerifiedArtistImage`, and by a check that nothing in `src/` reads `DISCFOLIO_DEMO_MODE` for Artist images. Prior art: the existing demo artwork and Artist image tests.
- 02 is tested through `loadVerifiedArtistImage` with Commons fixtures for CC0, public domain with a link, public domain without a link, and a refused CC BY-NC image. Also check `File:Raye8888.jpg` on RAYE's page in the demo.
- Screenshots of an Artist page with a CC0 caption, at 1280 and 390 wide, are attached to 02's Answer.

## Out of Scope

- Image sources other than Wikidata and Commons.
- Caching changes, which epic 19 covers.

## Further Notes

Decided in the follow-up triage grilling on 2026-12-26. Replaces follow-ups 17/04 and 17/09; the follow-ups were resolved at triage. Blocked by epic 19, which changes how Artist images are loaded and cached, and is in progress. 02 runs after 01 because both change the Artist image loader. Epic 19's spec calls these "Artist portraits"; the glossary term is **Artist image**.
