# 19: External image caching

Status: resolved

## Problem Statement

Release covers reload every time they appear: changing the format filter on the Releases list rebuilds every row, and each cover downloads again with caching turned off, so the list flashes skeletons. Closing and reopening an exact Release picker in the collection dialog reloads its covers too. Artist portraits are embedded as text in the page data, so they are sent again with every page load. Only Album covers are cached. The three kinds of image also use three different placeholders: "No artwork", "No exact cover" and "No verified artist image available".

## Solution

Every externally sourced image (Album covers, Release covers and Artist portraits) is cached in two layers: the browser keeps it across reloads through content-hashed URLs cached for a week, and one shared in-memory cache keeps recent images so a row that reappears shows its image at once. The Releases list no longer rebuilds its rows when the format changes. One shared placeholder replaces the three wordings.

## User Stories

1. As the user, I want Release covers to stay in place when I change the format filter, so that the list does not flash.
2. As the user, I want covers to stay in place when I filter, sort or collapse an Edition group, so that browsing feels instant.
3. As the user, I want reopening an exact Release picker to show its covers at once, so that the dialog does not reload images.
4. As the user, I want images I have seen to appear at once after a reload, so that pages open quickly.
5. As the user, I want a refreshed cover to replace the old one, so that caching never shows a stale image.
6. As the user, I want Artist portraits to load like covers, so that Artist pages and search results open quickly.
7. As the user, I want one placeholder look for a missing image, so that missing artwork looks the same everywhere.
8. As a screen reader user, I want the placeholder to say which image is missing, so that I know whether it is the Album cover, a Release cover or a portrait.
9. As a developer, I want one client image cache for every external image, so that caching behaves the same everywhere.
10. As a developer, I want every image route to send the same caching headers, so that the browser cache works the same for each kind.

## Implementation Decisions

- Release covers and Artist portraits adopt the Album cover pattern: the route redirects to a URL carrying a hash of the image content and serves that URL as public, immutable and cached for a week; a missing or failed image is never cached.
- Artist portraits move from being embedded in page data to their image route.
- One shared in-memory client cache, generalised from the Album cover cache (64 entries today; the size may change when measured), backs all three image components.
- The Releases list keeps its rows mounted across format changes instead of remounting the whole list.
- One shared placeholder atom, scaled to its size, replaces the three placeholder wordings; its screen reader text names the missing image.

## Testing Decisions

- Image routes are tested at the route seam: a hashed URL is cached as immutable, a stale hash redirects to the current one, missing and failed images are not cached. Prior art: the existing Album artwork route tests.
- A browser test counts artwork requests while switching formats on the Releases list and expects no new request for covers already shown, and the same for reopening an exact Release picker.
- The shared cache is tested as a module: least recently used entries are evicted and their object URLs released.

## Out of Scope

- Server-side storage of images. It is in place for Album covers and Artist portraits, but not for exact Release covers (the review found this; follow-up [05](./issues/05-store-release-covers-on-the-server.md)).
- Changes to which images are fetched or how artwork is chosen.

## Further Notes

Decided in the grilling session on 2026-12-25 after a demo walkthrough of every view. Findings U4, U5 and F13; decisions D5, D6 and D22.
