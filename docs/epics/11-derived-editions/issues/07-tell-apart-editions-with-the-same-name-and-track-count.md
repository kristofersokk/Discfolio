# 07: Tell apart Editions with the same name and track count

**Type:** follow-up

Found while building [02](./02-name-and-order-derived-editions.md). Two
Editions with the same name are told apart by their track counts, such as
"Deluxe edition (18 tracks)". That fails when they also have the same number
of tracks:

- two Deluxe tracklists with different bonus tracks of the same length;
- two Expanded editions, for example a Japanese and a UK bonus track, which
  are both "Expanded edition (+1 tracks)", since an Expanded edition's
  track count follows from the Standard edition's.

Such Editions keep the same name, are ordered by name, and show apart only
by their Releases and Formats.

**Blocked by:** None.

**Status:** needs-triage

- [ ] Decide how Editions with the same name and track count are told
      apart, such as by the country or date of their earliest Release, or by
      a number.
