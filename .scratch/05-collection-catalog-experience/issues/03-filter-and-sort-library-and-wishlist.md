# 03: Filter and sort the Library and Wishlist

**Type:** implementation

**What to build:** Help collectors find and organize saved Editions using Format, text, and added-date controls while retaining accurate collection history and counts.

**Blocked by:** None (can start immediately).

**Status:** ready-for-agent

- [ ] Provide accessible segmented Format controls for Library and Wishlist, including All and unknown owned Formats; an any-Format wish matches each specific Format.
- [ ] Filter by Album title, Artist, or Edition name; include Albums with any matching entry and show only matching Editions.
- [ ] Sort by Album title by default, or by Artist or date added; date sorting uses the newest matching entry per Album and puts unknown dates last.
- [ ] Record actual addition dates for new Copies and Wishlist selections; editing or re-adding an existing entry preserves its date, while removing and adding it later creates a new date. Do not invent dates for legacy entries.
- [ ] Preserve filters and sorting on return and reload using shareable URL state where practical; keep Album counts independent of filters and distinguish empty lists from no matches.
- [ ] Preserve existing data with append-only migrations, maintain keyboard/screen-reader and responsive behavior, and update directly conflicting collection guidance in project documentation.
- [ ] Add focused tests for Format matching, matching Editions, sort order, date lifecycle and unknown dates, restored state, and unfiltered counts.
