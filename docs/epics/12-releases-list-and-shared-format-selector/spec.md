# 12: Releases list and shared format selector

Status: ready-for-agent

## Problem Statement

The Releases list on the album page is a long column of heavy cards. Each card
repeats metadata lines, source notes, an Edition select and expandable notes.
That makes the list slow to scan and hard to compare pressings in. Derived
Editions (spec 11) give the list a natural structure that it does not use yet.
The format selector above the list is the one collectors like, but the Library
and Wishlist filter does the same job with a separately built control that
looks similar and behaves differently. UI changes have also been merged
without anyone looking at them in realistic data.

## Solution

Redesign the Releases list so that it is grouped by Edition and easy to scan
and compare. Choose the design from two or three throwaway variants
prototyped in demo mode, not in Figma. Extract the segmented format selector
above the Releases list into a shared component, and use it for the Library
and Wishlist format filter too, styled to fit each page. Add a convention that
every UI change is reviewed in demo mode at desktop and mobile widths, with
screenshots.

## User Stories

1. As a collector, I want Releases grouped under their Editions, so that I can see which pressings belong to the deluxe and which to the standard version.
2. As a collector, I want each Release row to show the details that tell pressings apart at a glance (Format and disc count, country or region, year, label and catalog number, disambiguation), so that I can find my copy quickly.
3. As a collector, I want the less important details behind the source menu or an expandable area, so that rows stay compact.
4. As a collector, I want to see which Releases I own or want straight from the list, so that I don't have to cross-check my Library.
5. As a collector, I want to add a Release to my Library or Wishlist from its row, so that saving the exact pressing is one step.
6. As a collector, I want to move a Release to another Edition from its row, so that correcting a grouping is easy.
7. As a collector, I want Edition groups collapsible, so that I can hide Editions I don't care about.
8. As a collector, I want the format selector, search and sort to keep working over the grouped list, so that I can narrow down long lists.
9. As a collector, I want an empty-result message that says which filter hid everything, so that I know how to get Releases back.
10. As a collector, I want the list to work well on a phone, so that I can check pressings in a record shop.
11. As a collector, I want the list to be usable with a keyboard and a screen reader, so that everyone can browse Releases.
12. As a collector, I want the Library and Wishlist format filter to look and behave like the selector above the Releases list, so that the app feels consistent.
13. As a collector, I want the format filter to keep its value in the URL, so that a filtered Library can be bookmarked and shared.
14. As a collector, I want the Unknown option in the format filter only when something has an unknown Format, so that the filter offers only useful options.
15. As the user, I want to pick the Releases list design from a few working variants with real data, so that the final design is chosen by looking, not by guessing.
16. As a maintainer, I want one format selector component with a small set of looks, so that format filtering is built once.
17. As a maintainer, I want the conventions to require reviewing every UI change in demo mode at desktop and mobile widths, with screenshots, so that visual problems are caught before merging.

## Implementation Decisions

- Prototype first. Build two or three throwaway Releases-list variants that
  run in demo mode, take Playwright screenshots of each at desktop and mobile
  widths, and let the user choose. Only the chosen variant is built properly.
  Throwaway code is deleted. The chosen design and screenshots are recorded in
  the epic.
- The list is grouped by derived Edition in the Edition order from spec 11.
  Each group header shows the Edition name, its track count and the Formats it
  exists in.
- Rows show the distinguishing details from the Release metadata of spec 10.
  Status, data quality, barcode, per-disc track counts and notes move to the
  source menu's metadata table or an expandable area.
- Each row shows whether the Release is owned or wanted, and offers actions to
  add it to the Library or Wishlist and to move it to another Edition. The
  move is the Edition correction from spec 11.
- The shared format selector is extracted from the segmented control above
  the Releases list (built on base-ui tabs). It is a single-choice filter with
  All, the known Formats, and an optional Unknown. It accepts the options, the
  selected value, a change handler, an accessible label and a look variant.
  The Releases list and the Library and Wishlist format filter both use it.
  The current Library filter's markup and its separate list of format options
  are removed. The Library and Wishlist variant may differ in look, but it
  keeps the same behaviour and accessibility. The URL-backed state is kept.
- The checkboxes used to choose a Copy's or wish's Formats are not changed by
  this spec.
- Conventions gain a UI review rule: every change to the UI is checked in
  `npm run demo` at desktop and mobile widths, and Playwright screenshots are
  attached to the issue before it is resolved. Demo mode has a seeded Library
  and Wishlist, which makes this possible.

## Testing Decisions

- Good tests drive the real pages in a browser and check what a collector can
  see and do, not component internals or class names.
- Prior art: the existing Playwright browser tests for Release discovery,
  exact-Release selections and Edition selections, run against the demo or
  browser-test server with a temporary database.
- Cover these cases:
    - Releases appear under their Edition headers;
    - the format selector filters the grouped list, and search and sort still
      work with it;
    - the empty-filter message appears;
    - owned and wanted Releases are marked;
    - adding a Release to the Library from its row works;
    - moving a Release to another Edition works and survives a reload;
    - the Library and Wishlist filter, now the shared selector, filters the
      collection and keeps its value in the URL;
    - the selector works with the keyboard.
- Visual review screenshots in demo mode, at desktop and mobile widths, are
  part of resolving each UI issue, per the new convention.

## Out of Scope

- Figma or any external design tool.
- Changing the format checkboxes in the Copy and wish editors.
- Loading skeletons and spinners (spec 13).
- Changes to Edition derivation rules.

## Further Notes

Depends on spec 11. Spec 13 follows this one, so the redesigned list gets its
skeleton once.
