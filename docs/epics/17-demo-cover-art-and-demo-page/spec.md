# 17: Demo cover art and demo page

Status: ready-for-agent

## Problem Statement

In the demo every Album, Release and Artist shows a placeholder, so the Library grid, the Album page and design rounds cannot be judged on real-looking images. The demo page itself is barely styled: link text runs into its description, links do not look like links, and headings have no spacing. Searching the demo for an Artist whose Album is in the Library finds the Artist but no Albums.

## Solution

On first start the demo downloads real cover art for its seeded Albums and Releases and portraits for the Artists it links to, keeps them in a gitignored folder, and serves them through its mock artwork services. Without network it starts anyway with placeholders and tries again next start. The demo page is rebuilt from the app's shared components, and the demo's Album search finds the seeded Albums.

## User Stories

1. As the user, I want demo Albums to show real covers, so that I can judge the Library and Wishlist grids visually.
2. As the user, I want demo Releases to show real covers, so that the Album page and the collection dialog look as they will with real data.
3. As the user, I want the Artists the demo links to to show portraits, so that the Artist page and search results are judged with images.
4. As a designer running a design round, I want screenshots of the demo to contain real artwork, so that the chosen design holds up with real images.
5. As a developer, I want the downloaded images kept out of git, so that copyrighted images are not redistributed by the repository.
6. As a developer, I want the demo to start without network, so that a missing download never blocks a demo.
7. As a developer, I want a failed or partial download retried on the next start, so that the images fill in without manual steps.
8. As a developer, I want images already downloaded to be reused, so that later starts are fast and offline.
9. As a developer, I want the demo database and fixtures to stay as they are apart from artwork, so that existing demo tests keep their meaning.
10. As the user, I want the demo page's sections, links and descriptions laid out clearly, so that I can find each preview quickly.
11. As the user, I want demo links to look like links or cards, so that I know what I can open.
12. As the user, I want searching the demo for an Artist with a seeded Album to list that Album, so that search can be tried in the demo.

## Implementation Decisions

- The demo downloads, on its first start, a cover for every seeded Album and Release and a portrait for each Artist the demo page links to, from the same sources the app uses (the Cover Art Archive for covers), at about 250px.
- Images go to a gitignored folder outside the per-run temporary demo directory, so they survive demo restarts; the mock artwork services serve from it and fall back to the existing placeholders for anything missing.
- The download runs in the background after the demo is ready, so start-up time is unchanged; a failed item is retried on the next start; nothing is committed.
- The demo page uses existing shared components (cards with a title, a description and a link, buttons for primary actions); it gets no design round.
- The mock catalog's Album search matches seeded Albums by title and Album artist, as MusicBrainz would.

## Testing Decisions

- Tests check behaviour through the demo's public seams: the artwork routes return an image when one is downloaded and the placeholder otherwise.
- The downloader is tested as a module with a fake fetcher: it skips existing files, records failures for retry, and never throws when offline. No test reaches the network.
- A browser test with the demo app checks that searching a seeded Album artist lists their seeded Album. Prior art: the existing demo-mode and search browser tests.

## Out of Scope

- Committing any downloaded image to the repository.
- Changing what the demo seeds apart from artwork.
- Image caching in the app itself (epic 19).

## Further Notes

Decided in the grilling session on 2026-12-25 after a demo walkthrough of every view. Findings F12, F20 and F21; decisions D7 and D8.
