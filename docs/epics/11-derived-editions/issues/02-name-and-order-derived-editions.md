# 02: Name and order derived Editions

**Type:** implementation

**What to build:** Derived Editions get names collectors recognise: a keyword from a member Release's disambiguation, title or disc titles (Super Deluxe, Deluxe, Expanded, Anniversary, Remastered, most specific wins), or "Expanded edition (+N tracks)" for a group that adds tracks to the Standard edition with no keyword. Same-named Editions are told apart by track count. The album page and collection editors list Editions as Standard, named Editions alphabetically, Expanded editions by track count, then Unknown, each showing the Formats its Releases come in.

**Blocked by:** 01: Derive Editions from tracklists, replacing manual Editions.

**Status:** claimed

- [ ] Keywords live in one easy-to-extend list and match case-insensitively.
- [ ] A group containing all of the Standard edition's recordings with no keyword is "Expanded edition (+N tracks)"; any other unnamed group joins the Unknown edition.
- [ ] Duplicate names get track counts, such as "Deluxe edition (18 tracks)".
- [ ] Editions are ordered as specified and show their Formats on the album page and in the collection editors.
- [ ] Route tests cover: a deluxe CD with extra tracks and "Deluxe" in its disambiguation gives a Deluxe edition; a Japanese CD with one bonus track gives "Expanded edition (+1 tracks)"; Super Deluxe wins over Deluxe; a Remastered group with new recordings is separate from the original; an Album with one tracklist shows a single Standard edition.

## Answer

Data part done; the visual design is still being chosen with the user, so
this ticket stays claimed.

- **Model.** `editions` rows also store a derived `name` and the
  `track_count` of their tracklist. `kind` is `standard`, `named` (a
  keyword), `expanded` or `unknown`. The baseline migration was changed in
  place.
- **Naming.** In `src/library/edition-derivation.ts`, `editionKeywords`
  lists Super Deluxe, Deluxe, Expanded, Anniversary and Remastered, most
  specific first. A keyword matches as a whole word, case-insensitively, in
  any member Release's disambiguation, title or disc titles and names the
  group "<Keyword> edition". The Standard group is named first, so it is
  never renamed by a keyword. A group without a keyword that holds every
  Standard recording is "Expanded edition (+N tracks)", where N is the
  number of extra recordings. Every other group joins the Unknown edition.
  Two keyword Editions with the same name get their track counts, such as
  "Deluxe edition (18 tracks)". Track counts are the number of distinct
  recordings on the tracklist.
- **Standard tie-break.** The demo's Full Circle showed that a same-day CD
  and "Full Circle (Deluxe)" tie on date and size. Between groups of the
  same size, the one without a keyword wins, then the one with fewer
  recordings.
- **Identity.** A group sharing no Releases with a stored Edition first
  takes a stored Edition of its kind and name (so a new Deluxe Release
  takes an emptied Deluxe edition a Copy kept, not an emptied Anniversary
  one). A Standard or Unknown group then takes one of its kind, as in 01.
  Any group then takes a stored Edition without Releases.
- **Order.** `compareEditions` orders the Editions route, the selections
  route and the editors: Standard, named Editions alphabetically, Expanded
  editions by track count, then Unknown. The selections route also returns
  each Edition's Formats.
- **Collection editor.** Each Edition's fieldset shows a muted "Formats:
  CD, Digital" line under its name.
- **Demo.** Full Circle has its real tracklists, so its CD is the Standard
  edition and "Full Circle (Deluxe)" a Deluxe edition. Its real second
  digital Release is listed without tracks and lands in the Unknown
  edition.
- **Follow-up:** [07](./07-tell-apart-editions-with-the-same-name-and-track-count.md).
