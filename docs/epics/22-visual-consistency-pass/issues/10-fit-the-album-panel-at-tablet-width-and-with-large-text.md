# 10: Fit the Album page's top panel at tablet width and with large text

**Type:** follow-up

**Found in:** the review of epic 22.

**Status:** needs-triage

## Problem

The top panel of the Album page (`.album-hero`) is too tight in two cases:

- At 768 px wide with the sidebar expanded, the title breaks inside a word, as
  in "Requir / ed".
- At 1280 px wide with 32 px root text, the page scrolls sideways by 95 px. Two
  buttons reach past the edge, probably the panel's Library and Wishlist
  buttons.

The Search page also scrolls sideways, by 2 px, at 320 px wide with 32 px root
text. The cause was not found.

## Suggestion

Lay the panel out with a container query, so that it follows its own width
instead of the window's, as
[06](06-fit-the-browse-controls-at-any-width.md) did for the browse controls.
