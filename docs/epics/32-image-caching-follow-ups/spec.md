# 32: Image caching follow-ups

Status: ready-for-agent

## Problem Statement

Two gaps were left after epic 19's review. Exact Release covers are not stored on the server: every request for a Release cover without a `?v=` hash downloads it from Cover Art Archive (up to 8 s) only to compute the hash before the redirect. So after a reload, a Release cover the browser already holds still waits for a full download, and epic 19's story 4 ("images I have seen appear at once after a reload") is not met for Release covers. Separately, when the Artist image service cannot be reached (a 503), the Artist page shows the "Artist image missing" placeholder, as if the Artist had no image, and there is no way to retry without reloading. Release covers already show "Artwork could not be loaded." with a Retry button in that case.

## Solution

Exact Release covers are stored on the server like Album covers, so a cover seen once is answered from storage and appears at once after a reload. An Artist image that could not be loaded shows an error with a Retry button, separate from the placeholder shown for an Artist that has no image.

## User Stories

1. As the user, I want a Release cover I have seen to appear at once after a reload, so that the Releases list does not wait on Cover Art Archive for images I already have.
2. As the user, I want a Release cover to keep showing when Cover Art Archive is slow or down, once it has been stored, so that my Releases list does not depend on another service being up.
3. As the user, I want refreshing an Album's catalog metadata to also refresh its stored Release covers, so that a cover changed on Cover Art Archive reaches me.
4. As the user, I want a Release with no cover on Cover Art Archive to still show the missing-image placeholder, so that missing and failed covers stay distinct.
5. As the user, I want an Artist image that failed to load to say so and offer Retry, so that I can get it back without reloading the page.
6. As the user, I want an Artist with no Artist image to keep showing the placeholder, so that a missing image is not mistaken for an error.
7. As the user, I want an Artist image that loaded but could not be shown to count as failed, not missing, so that I can retry it.
8. As the user, I want a retried Artist image that loads to show with its credit, so that a retry ends where a first successful load would.

## Implementation Decisions

- 01, Release covers:
    - Exact Release covers use the existing cached artwork table under the key `release:<id>`, which `albumArtwork` and `refreshArtwork` already read and write. No new table and no migration.
    - The exact Release artwork lookup reads the stored cover first and asks Cover Art Archive only when none is stored. A downloaded cover is stored before it is returned. A missing or failed download is not stored, as today.
    - The Release artwork route, with or without a `?v=` hash, answers from storage without contacting Cover Art Archive when a cover is stored. A stale hash still redirects to the current one.
    - Refreshing stays as it is: the Album metadata refresh already refreshes `release:<id>` covers for saved Albums' Releases. Covers of Releases of Albums that are not saved are stored like Album covers of unsaved Albums and not refreshed.
    - The in-memory map of redirected covers in the route was a stand-in for storage and is removed once covers are stored.
- 02, Artist image retry:
    - The Artist image view tells three outcomes apart, as the Release cover view does: missing (a 404, or an Artist with no Artist image), failed (a 503, any other failed response, a response that is not an image or has no valid credit, a network error, or an image the browser could not decode) and ready.
    - Failed shows a status message ("Artist image could not be loaded.") and a shared `Button` "Retry Artist image". Retry fetches again, showing the loading Skeleton meanwhile. Only a ready image is kept in the client image cache.
    - Missing keeps the existing placeholder with no Retry.

## Testing Decisions

- Test behaviour through the existing seams: the Release artwork route and lookup, and the Artist image view. Point the code at a mock Cover Art Archive or Artist image route; do not test the cache map or component state directly.
- 01: a Release cover fetched once is answered from storage, with and without a hash, while the mock Cover Art Archive counts no further requests and while it is down. A missing cover is still a 404, and a failed download is still a 503 and is not stored. Prior art: `tests/release-artwork.test.ts`, `tests/artist-image-route.test.ts`.
- 02: a 503 shows the error and Retry, Retry after the service recovers shows the image and its credit, and a 404 shows the placeholder with no Retry. Prior art: `tests/artist-image-view.test.ts` and the Artist browser tests in `tests/artist-browser.app.test.ts`.
- Screenshots of the failed Artist image with its Retry button, at 1280 and 390 wide, are attached to 02's Answer.

## Out of Scope

- Changes to which image is chosen for an Album, Edition or Release, or to Artist image sources and licences (epic 27).
- Limits on how much artwork is stored, or removing stored covers of Albums that are not saved.
- Retry for Album covers, which already have one.

## Further Notes

- Decided in the follow-up triage on 2026-12-26. Replaces follow-ups [19/05](../19-external-image-caching/issues/05-store-release-covers-on-the-server.md) (01) and [19/06](../19-external-image-caching/issues/06-retry-a-portrait-that-failed-to-load.md) (02); both were resolved at triage.
- Blocked by epic 27, whose 02 changes the Artist image credit schema in the same view that 02 here changes.
- 19/06 calls it an "Artist portrait"; the glossary term is **Artist image**.
