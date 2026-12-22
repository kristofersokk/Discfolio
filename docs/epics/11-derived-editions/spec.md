# 11: Derived Editions

Status: resolved

## Problem Statement

Collectors think in Editions, such as the standard or the deluxe version of an
Album, and an Edition spans Formats: the same deluxe album on vinyl and CD is
one Edition. MusicBrainz has no Edition concept. Today every Edition is
created by hand, and each Release has to be assigned to a Standard or named
Edition one by one. For Albums with many Releases this is tedious, so most
Releases stay unclassified, and the Library and Wishlist cannot reliably say
which Edition someone owns or wants.

## Solution

Derive Editions automatically from tracklists, as recorded in ADR 0005.
Releases of an Album with the same set of MusicBrainz recordings are one
Edition, whatever their Format. Editions are named by rules: Standard, a name
taken from a keyword such as Deluxe, Expanded with its number of extra tracks,
or Unknown. Editions are derived again on every catalog refresh while Copies
and wishes keep pointing at the right Edition. A collector can move a Release
to another Edition or rename an Edition, and those corrections always win.
Creating and assigning Editions by hand goes away.

## User Stories

1. As a collector, I want an Album's Releases grouped into Editions automatically, so that I don't have to sort them by hand.
2. As a collector, I want vinyl, CD and digital Releases with the same tracklist in one Edition, so that an Edition means the same music in any Format.
3. As a collector, I want the Edition matching the earliest official Release called the Standard edition, so that the ordinary version is easy to find.
4. As a collector, I want a tie for Standard settled by the tracklist with the most Releases, so that the choice is predictable.
5. As a collector, I want an Edition named Deluxe, Super Deluxe, Expanded, Anniversary or Remastered when its Releases say so, so that names match what is printed on the sleeve.
6. As a collector, I want an Edition that adds tracks to the Standard one, with no keyword, called "Expanded edition (+N tracks)", so that I can see what it adds.
7. As a collector, I want Releases whose Edition can't be determined in an Unknown edition, so that nothing is guessed.
8. As a collector, I want Releases with no tracklist in MusicBrainz in the Unknown edition, so that missing data does not create false Editions.
9. As a collector, I want to move a Release into a different Edition, so that I can fix a wrong grouping.
10. As a collector, I want to move a Release out of the Unknown edition into an existing Edition, so that I can classify vinyl whose tracks are not in MusicBrainz.
11. As a collector, I want to rename an Edition, so that it uses the name I know.
12. As a collector, I want my moves and renames kept after a catalog refresh, so that refreshing never undoes my work.
13. As a collector, I want to undo a correction and go back to the derived result, so that I can recover from a mistake.
14. As a collector, I want my Copies and wishes to stay on the same Edition after MusicBrainz data changes, so that refreshes do not move what I own or want.
15. As a collector, I want to save an Edition in a Format without choosing a specific Release, so that I can record ownership without finding the exact pressing.
16. As a collector, I want to choose a specific Release within an Edition, so that I can record the exact pressing when I know it.
17. As a collector, I want Editions shown in a stable order, Standard first, then named ones, then Unknown, so that the list is predictable.
18. As a collector, I want each Edition to show which Formats it exists in, so that I know whether, say, a deluxe vinyl exists.
19. As a collector, I want Editions to keep working when MusicBrainz is unreachable, so that my collection stays usable offline.
20. As a collector, I want an Album with one tracklist to show a single Standard edition, so that simple Albums stay simple.
21. As a collector, I want a Remastered Edition separate from the original when MusicBrainz gives it new recordings, so that I can tell them apart.
22. As a demo user, I want demo Albums to show derived Editions, including a deluxe and an Unknown example, so that I can see how grouping works.
23. As a maintainer, I want the manual Edition creation and Release assignment code removed, so that there is one way Editions come about.

## Implementation Decisions

- An Edition is a stored entity that belongs to an Album. Derivation runs on
  Release discovery and on every catalog refresh. It never runs on page render
  alone.
- Grouping: Releases with the same tracklist fingerprint (spec 10) form one
  derived group. Releases without a fingerprint go to the Unknown edition.
- Naming, applied in this order:
    1. The Standard edition is the group containing the earliest Official
       Release by date. On a tie, or when no Official Release has a date, the
       group with the most Releases wins. Between groups of the same size,
       one without a keyword wins, then the one with fewer recordings, so a
       same-day Deluxe Release does not become the Standard edition. If every
       Release lacks a fingerprint, there is no Standard edition, only
       Unknown.
    2. A keyword found case-insensitively in a member Release's disambiguation,
       title or disc titles names the group: Super Deluxe, Deluxe, Expanded,
       Anniversary, Remastered. The most specific keyword wins (Super Deluxe over
       Deluxe). Keywords are kept in one list that is easy to extend.
    3. A group whose recordings include all of the Standard edition's, with no
       keyword, is "Expanded edition (+N tracks)", or "(+1 track)" for one.
    4. Otherwise the group is the Unknown edition. All such groups and all
       Releases without a fingerprint share a single Unknown edition per Album.
    5. Two groups that end up with the same name are told apart by their track
       counts, for example "Deluxe edition (18 tracks)". Groups whose names
       still match get the country of their earliest Release when those all
       differ, else its date, else a number, for example
       "Expanded edition (+1 track, Japan)" (follow-up 07).
- Stable identity: after deriving, match each new group to the stored Edition
  it shares the most member Releases with, and keep that Edition's identity.
  A group with no overlap creates a new Edition. A stored Edition left with no
  Releases is kept while any Copy or wish references it, and removed otherwise.
- Corrections are stored per Release MBID and per Edition, separately from
  derived values (ADR 0002):
    - a Release moved to another Edition;
    - an Edition renamed.
      They are applied after derivation, on every refresh, and win over it. A
      correction can be removed to go back to the derived result.
- Copies and Wishlist selections reference an Edition, with a Format and
  optionally a specific Release, as today. When a Copy names a Release, the
  Copy's Edition follows that Release's Edition after re-derivation.
- Remove the Standard-edition and named-edition tables, manual Edition
  creation, the per-Release Edition select used for assignment, and the
  Edition suggestions. The Release-move and Edition-rename corrections replace
  them. Schema changes go into the baseline migration in place (spec 09).
- The album page and the collection editors list Editions in the order
  Standard, named Editions alphabetically, Expanded editions by track count,
  then Unknown. Each Edition shows the Formats its Releases come in.
- The glossary already defines Edition, Standard edition and Unknown edition
  this way. Code uses those names.

## Testing Decisions

- Good tests feed recorded MusicBrainz responses through the real routes and
  check which Editions, names and memberships come out, and where Copies and
  wishes point. They do not test the grouping helper's internals.
- The seam is the album Releases and Editions routes with the fake
  MusicBrainz HTTP server and a temporary database, following the existing
  Release-discovery and Edition tests.
- Cover these scenarios:
    - five Releases in four Formats with one fingerprint give one Standard
      edition;
    - a deluxe CD with extra tracks and "Deluxe" in its disambiguation gives a
      Deluxe edition;
    - a Japanese CD with one bonus track and no keyword gives
      "Expanded edition (+1 tracks)";
    - a vinyl Release without tracks lands in the Unknown edition;
    - Super Deluxe wins over Deluxe;
    - a tie for Standard is settled by group size;
    - a moved Release and a renamed Edition survive a refresh, and undoing them
      restores the derived result;
    - a Copy on an Edition keeps its Edition when MusicBrainz adds a Release to
      the group;
    - a Copy naming a Release follows that Release to its new Edition;
    - an emptied Edition that a wish references is kept;
    - offline, the stored Editions are served unchanged.
- The existing Edition, Edition-selection and exact-Release browser tests are
  updated to the new flow.

## Out of Scope

- Matching Editions across different Albums or release groups.
- Detecting Editions from artwork, label or track titles when recordings are
  missing.
- The Releases list layout (spec 12).

## Further Notes

Depends on spec 10 for the tracklist fingerprint. ADR 0005 records the
reasons, the alternatives that were rejected, and the request cost: several
rate-limited MusicBrainz requests for Albums with many Releases.
