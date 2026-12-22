# 02: Name and order derived Editions

**Type:** implementation

**What to build:** Derived Editions get names collectors recognise: a keyword from a member Release's disambiguation, title or disc titles (Super Deluxe, Deluxe, Expanded, Anniversary, Remastered, most specific wins), or "Expanded edition (+N tracks)" for a group that adds tracks to the Standard edition with no keyword. Same-named Editions are told apart by track count. The album page and collection editors list Editions as Standard, named Editions alphabetically, Expanded editions by track count, then Unknown, each showing the Formats its Releases come in.

**Blocked by:** 01: Derive Editions from tracklists, replacing manual Editions.

**Status:** resolved

- [x] Keywords live in one easy-to-extend list and match case-insensitively.
- [x] A group containing all of the Standard edition's recordings with no keyword is "Expanded edition (+N tracks)"; any other unnamed group joins the Unknown edition.
- [x] Duplicate names get track counts, such as "Deluxe edition (18 tracks)".
- [x] Editions are ordered as specified and show their Formats on the album page and in the collection editors.
- [x] Route tests cover: a deluxe CD with extra tracks and "Deluxe" in its disambiguation gives a Deluxe edition; a Japanese CD with one bonus track gives "Expanded edition (+1 tracks)"; Super Deluxe wins over Deluxe; a Remastered group with new recordings is separate from the original; an Album with one tracklist shows a single Standard edition.

## Answer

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
  number of extra recordings, singular for one: "(+1 track)" (the user's
  decision). Every other group joins the Unknown edition.
- **Same names.** Two keyword Editions with the same name get their track
  counts, such as "Deluxe edition (18 tracks)" ("1 track" in the singular).
  Track counts are the number of distinct recordings on the tracklist.
  Editions whose names still match are told apart, as the user decided in
  follow-up [07](./07-tell-apart-editions-with-the-same-name-and-track-count.md),
  by the country of their earliest Release when those countries all
  differ, as "Expanded edition (+1 track, Japan)", otherwise by its date,
  as "Deluxe edition (18 tracks, 2019-05-03)". The earliest Release is the
  one with the earliest date; undated Releases come last and ties go to the
  lower MBID. The country is the English region name (`countryName` in
  `release-region.ts`: Japan, United Kingdom, Europe, Worldwide); Release
  cards still show ISO codes such as JP. My own choice, not the user's:
  when neither country nor date differs, the Editions after the first in
  earliest-Release order are numbered, as "Expanded edition 2 (+1 track)".
  A name that is already unique is kept unchanged. Found in review and left as is: with
  three or more same-named Editions, the country is used only when every
  country differs, so JP, GB and GB fall through to dates; and `Intl` names
  historical MusicBrainz codes loosely (DD reads "Germany").
- **Standard tie-break.** The demo's Full Circle showed that a same-day CD
  and "Full Circle (Deluxe)" tie on date and size. Between groups of the
  same size, the one without a keyword wins, then the one with fewer
  recordings. The rule is added to the spec.
- **Identity.** A group sharing no Releases with a stored Edition first
  takes a stored Edition of its kind and name (so a new Deluxe Release
  takes an emptied Deluxe edition a Copy kept). A Standard or Unknown
  group then takes one of its kind, as in 01. Any group then takes a stored
  Unknown edition without Releases, such as one a selection made before
  discovery; found in review, an emptied named or Expanded edition is no
  longer taken and renamed this way, so its Copies and wishes stay put.
  Found in the epic review: only before any Release has an Edition, so an
  emptied Unknown edition a Copy or wish keeps is not taken and renamed by
  a new named or Expanded group either.
- **Order.** `compareEditions` orders the Editions route, the selections
  route and the editors: Standard, named Editions alphabetically, Expanded
  editions by track count, then Unknown. The selections route also returns
  each Edition's Formats. Found in the epic review and kept: a group named
  by the keyword "Expanded" is a named Edition, as the glossary defines an
  Expanded edition as one with no keyword, so "Expanded edition" sorts
  alphabetically among the named Editions, before any "Expanded edition
  (+N tracks)"; a route test covers it.
- **Design (chosen by the user: candidate A of three).** Edition cards on
  the album page show their Formats in a muted line under the name, such
  as "CD · Digital" ("Formats:" for screen readers; "No Releases" for an
  emptied Edition), from `EditionFormatLine` in
  `src/app/albums/[id]/edition-labels.tsx`. A Release card names its
  Edition as the first chip of its details row, brand-coloured, dashed for
  the Unknown edition (`ReleaseEditionChip`); it replaces 01's stopgap
  "Edition:" line and settles follow-up 06. The collection editor shows the
  same Formats line under each Edition's name. The rejected candidates were
  a Format-chip card with a Release count and an uppercase Edition line
  above the Release title (B), and Format labels on the Edition artwork
  with a badge beside the title for non-Standard Editions only (C).
  Screenshots of the final design in demo mode, at 1280px and 390px, were
  shown to the user (Full Circle). In a second round the user asked for
  less vertical space on phones: below 42rem each Edition card is a row,
  with artwork of up to 4.5rem on the left (smaller on the narrowest
  screens and at 200% zoom) and the name, Formats line and actions on
  the right; desktop is unchanged. A browser test checks the row at 390px.
  In a third round the user asked for the text to line up with the icons
  and sit lower: the name and Formats line now start at the left edge of
  the Library icon's visible circle (a browser test checks they are within
  2px at 390px), with more space above the name.
- **Glossary.** Adds **Expanded edition**.
- **Demo.** Full Circle has its real tracklists, so its CD is the Standard
  edition and "Full Circle (Deluxe)" a Deluxe edition. Its real second
  digital Release is listed without tracks and lands in the Unknown
  edition.
- **Follow-ups:** [07](./07-tell-apart-editions-with-the-same-name-and-track-count.md),
  resolved in this ticket with the user's decision.
