# 43: Release filters and Edition names — issue map

## Decisions-so-far

- The [spec](./spec.md) defines the scope.
- Only the filters need a design round. The other tickets do not depend on each other.
- [01](./issues/01-choose-the-release-filters.md): One bar beside the Format tabs with a dropdown of counted chips per filter, one line on phones; rows name countries, with a bubble for several
- [02](./issues/02-say-in-edition-names-what-differs.md): Editions that share a name get the title of an extra Disc, else their Format, when no other has it, before country, date or number; stored Editions are also found by their former names
- [03](./issues/03-drop-the-disc-count-of-digital-releases.md): Digital Releases show no disc count; rows name countries, with "+N" and a bubble from the shared Tooltip for several; former countries such as the Soviet Union keep their own names
- [04](./issues/04-show-the-pointer-cursor-on-every-control.md): One base-layer rule gives every enabled control the pointer cursor, so the cursors of disabled and pending controls still win
- [06](./issues/06-name-countries-in-the-release-metadata.md): The metadata dialog names the countries of a Release and of its release events; an unknown code stays
- [05](./issues/05-filter-releases-by-their-details.md): One bar of filters for Packaging, Discs, Tracks and Country replaces the text field and the sort; the popover panel and choice chips are shared with the wish popover
- Review of the epic: six findings were fixed, and the Answers of [02](./issues/02-say-in-edition-names-what-differs.md), [03](./issues/03-drop-the-disc-count-of-digital-releases.md) and [05](./issues/05-filter-releases-by-their-details.md) describe those that change something. Emptied Editions no longer swap their Copies and wishes when their moves are undone; four countries have the same name in Edition names as in rows and filters; Up and Down go through the chips of a filter; and a test no longer asks the real Cover Art Archive. Accepted as they are: an emptied pair of Editions whose Disc titles are edited at MusicBrainz before their moves are undone gets new Editions, and Editions stored under the name of a former country's successor, such as "Russia" for the Soviet Union, are not found by it once emptied

## Issue order

| Ticket                                                                                                  | Blocked by | Status   |
| ------------------------------------------------------------------------------------------------------- | ---------- | -------- |
| [01: Choose the Release filters](./issues/01-choose-the-release-filters.md)                             | None       | resolved |
| [02: Say in Edition names what differs](./issues/02-say-in-edition-names-what-differs.md)               | None       | resolved |
| [03: Drop the disc count of digital Releases](./issues/03-drop-the-disc-count-of-digital-releases.md)   | None       | resolved |
| [04: Show the pointer cursor on every control](./issues/04-show-the-pointer-cursor-on-every-control.md) | None       | resolved |
| [05: Filter Releases by their details](./issues/05-filter-releases-by-their-details.md)                 | 01, 03     | resolved |
| [06: Name countries in the Release metadata](./issues/06-name-countries-in-the-release-metadata.md)     | None       | resolved |
