# 02: Name and order derived Editions

**Type:** implementation

**What to build:** Derived Editions get names collectors recognise: a keyword from a member Release's disambiguation, title or disc titles (Super Deluxe, Deluxe, Expanded, Anniversary, Remastered, most specific wins), or "Expanded edition (+N tracks)" for a group that adds tracks to the Standard edition with no keyword. Same-named Editions are told apart by track count. The album page and collection editors list Editions as Standard, named Editions alphabetically, Expanded editions by track count, then Unknown, each showing the Formats its Releases come in.

**Blocked by:** 01: Derive Editions from tracklists, replacing manual Editions.

**Status:** ready-for-agent

- [ ] Keywords live in one easy-to-extend list and match case-insensitively.
- [ ] A group containing all of the Standard edition's recordings with no keyword is "Expanded edition (+N tracks)"; any other unnamed group joins the Unknown edition.
- [ ] Duplicate names get track counts, such as "Deluxe edition (18 tracks)".
- [ ] Editions are ordered as specified and show their Formats on the album page and in the collection editors.
- [ ] Route tests cover: a deluxe CD with extra tracks and "Deluxe" in its disambiguation gives a Deluxe edition; a Japanese CD with one bonus track gives "Expanded edition (+1 tracks)"; Super Deluxe wins over Deluxe; a Remastered group with new recordings is separate from the original; an Album with one tracklist shows a single Standard edition.
