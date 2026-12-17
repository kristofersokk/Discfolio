# 03: Filter and sort the Library and Wishlist

**Type:** implementation

**What to build:** Help collectors find and organize saved Editions using Format, text, and added-date controls while retaining accurate collection history and counts.

**Blocked by:** None (can start immediately).

**Status:** resolved

- [x] Provide accessible segmented Format controls for Library and Wishlist, including All and unknown owned Formats; an any-Format wish matches each specific Format.
- [x] Filter by Album title, Artist, or Edition name; include Albums with any matching entry and show only matching Editions.
- [x] Sort by Album title by default, or by Artist or date added; date sorting uses the newest matching entry per Album and puts unknown dates last.
- [x] Record actual addition dates for new Copies and Wishlist selections; editing or re-adding an existing entry preserves its date, while removing and adding it later creates a new date. Do not invent dates for legacy entries.
- [x] Preserve filters and sorting on return and reload using shareable URL state where practical; keep Album counts independent of filters and distinguish empty lists from no matches.
- [x] Preserve existing data with append-only migrations, maintain keyboard/screen-reader and responsive behavior, and update directly conflicting collection guidance in project documentation.
- [x] Add focused tests for Format matching, matching Editions, sort order, date lifecycle and unknown dates, restored state, and unfiltered counts.

## Answer

Implemented in commits `e9a0f0e` and `52903b6`, with the integration merge
`b035fde` appending the date migration as `013-collection-entry-dates`. Library
and Wishlist browsing supports Format/text filtering, title/Artist/date-added
sorting, URL restoration, stable unfiltered Album counts, and distinct
empty/no-match states. Focused tests cover filtering, sorting, URL validation,
counts, and date lifecycle without inventing legacy history.
