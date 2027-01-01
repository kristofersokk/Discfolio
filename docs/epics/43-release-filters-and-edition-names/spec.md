# 43: Release filters and Edition names

Status: resolved

## Problem Statement

- The Releases list on the Album page is narrowed by a text field and a sort that do not help to find a Release: what differs between Releases is their Packaging, Discs, tracks and country.
- Editions with the same name are told apart by date, which hides the reason. "Port of Morrow" has two, "Expanded edition (+4 tracks, 2012-03-16)" and "(+4 tracks, 2012-03-20)", which look like one Edition with two dates. In fact the CD adds a disc titled "Acoustic EP", and the digital one adds two songs and two videos.
- A digital Release says "1 disc", which means nothing.
- Many controls do not show the pointer cursor, because the shared button never sets it.
- The "Editions" heading sits too close to the cards below it.

## Solution

Filters for Packaging, disc count, track count and country replace the text field and the sort. Edition names say what differs. Digital Releases have no disc count. Every enabled control has the pointer cursor, and the heading gets room.

## User Stories

1. As a collector, I want to filter an Album's Releases by Packaging, disc count, track count and country, so that I find the one in my hand.
2. As a collector, I want to choose several values of one filter, so that I can compare a few countries.
3. As a collector, I want to see only filters that can narrow the list, so that the page stays calm.
4. As a collector, I want Releases with unknown details to stay findable, so that a gap in the catalog does not hide one.
5. As a collector, I want to clear all filters at once, so that I get back to the whole list.
6. As a collector, I want the newest Releases first without having to choose it.
7. As a collector, I want an Edition's name to say what sets it apart, so that I do not take two Editions for a mistake.
8. As a collector, I want no disc count on digital Releases.
9. As a mouse user, I want the pointer cursor on everything I can press, so that I know what is a control.
10. As a reader, I want the Editions heading clearly above its cards.

## Implementation Decisions

- **Filters:** the Format tabs stay. A filter appears only when the Album's Releases differ in its detail. Values of one filter are alternatives, and different filters and the Format tab all have to match. A Release of several countries matches each of them.
- **Filter design:** each filter is a button in one bar beside the Format tabs, which opens its values as chips with the number of Releases of each. The [Answer of 01](./issues/01-choose-the-release-filters.md#answer) has the whole design and its wording. "Clear" and "Clear filters" leave the Format tab as it is.
- A Release whose detail is unknown is under "Unknown". That differs from a known absence: a Release without Packaging, and a digital Release, which has no disc count.
- The filters depend on all of the Album's Releases, not on those shown, so none vanishes while it is used. They are not kept in the address, as the text field was not.
- A Release row names its country as the filter does, such as United Kingdom instead of GB. A Release of several countries shows its first and how many others it has, such as "United Kingdom +2", and names them all in a bubble on hover, keyboard focus and tap, and to screen readers.
- The order is always newest first. Edition groups and their headers stay as they are.
- **Edition names:** Editions that still share a name after the present rules are told apart as the [glossary](../../glossary.md) says. Each takes the title of a Disc that the Standard edition does not have, else its Format when all its Releases have the same one. If that leaves two alike or one without a detail, the country, then the date, then a number tell them apart as now.
- A Disc title that only repeats the Edition's name or the Album's title is not used.
- Names told apart from a collector's own names follow the same order. An Edition keeps its identity, Copies, wishes and rename when only its name changes. Stored names change when the Editions are next derived.
- **Not done:** joining Editions whose recordings differ but whose track titles match. The case that suggested it turned out to be two really different Editions. A collector can move a Release by hand.
- **Discs:** a Release whose Discs are all digital shows no disc count and names its format once. Physical and mixed Releases keep theirs. The Disc stays in the glossary and the data.
- **Cursor:** one global rule for enabled buttons, links, tabs, selects, checkboxes, switches, radio buttons with their labels, and expanders. Disabled and pending controls keep their own cursors.
- The heading's distance has one sensible result, so it needs no design round.

## Testing Decisions

- Tests check the Releases shown, the names and the computed styles, not the components inside.
- No new seams. Filtering and names are tested through the module functions, as in `tests/release-order.test.ts` and `tests/derived-editions.test.ts`. The filters, cursors and distance are tested in browser tests, as in `tests/releases-list-browser.app.test.ts`.

## Out of Scope

- Filters on the discography, Library and Wishlist pages, which keep their text field and sort.
- Filters by label, barcode or year.

## Further Notes

Decided with the user in the grilling session of 2026-12-27. The Port of Morrow Releases were read from MusicBrainz that day: `94476f7c-ce18-4249-bc2b-adbcef8895fc` (digital) and `191d6c3e-2f2a-4961-abc3-d10bda2c1b80` (CD) share 10 recordings and none of their other four. The epic waits for [41](../41-album-wishes-and-direct-wishlist/spec.md), which changes the derivation of Editions and the Album page too.
