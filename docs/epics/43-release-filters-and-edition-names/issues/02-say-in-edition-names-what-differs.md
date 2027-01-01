# 02: Say in Edition names what differs

**Type:** implementation

**What to build:** Editions that share a name are told apart by the title of an extra Disc, else by their Format, before the country or date. See the [spec](../spec.md).

**Blocked by:** None

**Status:** resolved

- [x] A test with the Releases of "Port of Morrow" fails first and then gives "Expanded edition (+4 tracks, Acoustic EP)" and "Expanded edition (+4 tracks, Digital)".
- [x] Editions that these details leave alike, or one without such a detail, are told apart by country, date or number as before.
- [x] A Disc title that repeats the Edition's name or the Album's title is not used, and a title with brackets or a number at its end does not break the matching of stored Editions.
- [x] Deriving again renames a stored Edition and keeps its identity, Copies, wishes, moved Releases and the collector's rename.
- [x] A name told apart from a collector's own name follows the same order.
- [x] The demo has two such Editions.

## Answer

- **Order.** Editions that still share a name after the track counts first get
  the title of an extra Disc that none of the others has. The rest get their
  Format, if all their Releases have only that one and no other of the rest has
  it. Those still left get the country, date or number among themselves. A
  detail that two of them share is left out, as it tells nothing: two CDs stay
  "(18 tracks, 2026-05-03)". An Edition with no detail, country or date keeps
  its bare name beside the others.
- **Same Disc title, other Format.** Two Editions with the same Disc title get
  their Formats, not directly the country.
- **Which title.** A title counts as the Standard edition's own when one of its
  Releases has a Disc with that title; the stored Discs do not say which
  recordings they hold. The titles of later Discs come before that of the first
  one, which seldom is the extra one. Titles are compared without case.
- **Repeated names.** A title is not used when only words of the Edition's name
  are left without the Album's title, such as "Deluxe" or "Port of Morrow
  (Deluxe Edition)".
- **Stored Editions.** Groups are matched by shared Releases first, as before.
  One that shares none, such as an Edition whose Releases were moved away, is
  also found by the name of the former rules, as in "(+4 tracks, 2012-03-16)".
  Without that, undoing the move made a second Edition. The draft check compares
  ids and kinds, so new names leave a draft valid.
- **Demo.** Port of Morrow by The Shins is on the Wishlist, in place of
  "Dragons" by Ike Moriz, so that there are still 150 Albums.

Seen failing: the Port of Morrow test, also in the demo, gave the two dates
instead of "Acoustic EP" and "Digital"; the tests of the order, of repeated
titles and of collector names gave a date, country or number instead. With the
new names but without the former ones, the two tests of emptied Editions got
new ids instead of the stored ones. The test of a title with brackets and a
number at its end failed on the name, and then because undoing a move did not
load the Album's title, which is fixed.

No test was removed or weakened. The test of names that match a collector's
names got two more steps, for the Disc title and the Format.

**Changed after the review of the epic**

- **Swapped Copies:** the former name of one Edition can be the present name of
  another. With three Editions of one track more, of which only the first has a
  Disc "Demos", "(+1 track)" was the first one's former name and is the second
  one's present name. When all three were emptied and their moves undone, each
  took the Edition, and so the Copies and wishes, of another. Both names were
  tried together; now all the Editions are tried by one of the two rules, and
  then by the other. The rule that fits more of the Album's stored Editions
  comes first, as a derivation names them all.
- **Accepted:** two emptied Editions whose Disc titles are edited at MusicBrainz
  before their moves are undone get new Editions. So do Editions stored under a
  name that [03](./03-drop-the-disc-count-of-digital-releases.md) or the review
  changed, such as "Russia" for the Soviet Union or "Hong Kong SAR China": once
  emptied, they are not found by it.
- **Tests:** `derived-editions.test.ts` asked the real Cover Art Archive for
  covers. Its fake catalog answers those requests too now, with a 404, and the
  file takes 21 s instead of 104 s.

Seen failing: the new test of the three Editions, stored with their present or
former names and undone from the first or the last. Three of its four cases
failed, with the Copies of the three swapped. The fourth, with the former names
and undone from the first, passed before too. No test was removed or weakened.
