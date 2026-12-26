# 04: Browse controls overlap at tablet widths

**Type:** follow-up

**Found in:** 21/02, while checking the sidebar at 768 px.

**Status:** needs-triage

## Problem

From 48rem up, `.collection-browse-controls` in `src/app/globals.css` puts the
format pills and the search and sort fields side by side, by the window's
width and not by the room beside the sidebar. On the Library page at 768 px the
search field shrinks to 28 px, the sort field covers part of it, and both run
past the panel's right edge. At 900 px with the sidebar expanded they are 34 and
28 px wide. The old 14rem sidebar had the same fault (28 px at 768 px, 50 and
28 px at 900 px). Collapsing the sidebar helps but does not cure it: at 768 px
the fields are 58 and 29 px wide.

See the [expanded](../screenshots/21-02/tablet-expanded-768.png) and
[collapsed](../screenshots/21-02/tablet-collapsed-768.png) sidebar at 768 px.

## Suggestion

Choose the layout with a container query on the room the controls have, so that
the fields go below the pills until both fit, whichever form the sidebar has.
