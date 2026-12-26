# 16: Keep a leaving result card inside a narrower window

**Type:** implementation

**What to build:** A result card that leaves an animated list never makes the page wider than the window.

**Blocked by:** None

**Status:** needs-triage

Found while building [15](./15-fix-the-tests-that-fail-in-ci.md). `@formkit/auto-animate`, used through `src/app/list-animation.ts`, takes a removed card out of the layout at the last position and size it measured, and it measures again only some 260 ms or more after the window changes size. When new search results replace a card within that time after the window became narrower, the card keeps its old place for the 160 ms of its animation. At 320px, after 1280px, the page was 584px wide for that time, so it can scroll sideways briefly.

It takes a resize or a rotation and new results at almost the same moment, so few people will ever see it. Clipping sideways overflow on the result lists could prevent it, but it could also cut off focus outlines, so it needs a look at the page.
