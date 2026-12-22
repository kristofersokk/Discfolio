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

Until this was decided, such Editions kept the same name.

**Blocked by:** None.

**Status:** resolved

- [x] Decide how Editions with the same name and track count are told
      apart, such as by the country or date of their earliest Release, or by
      a number.

## Answer

The user decided: when Editions still share a name after the track count,
tell them apart by the country of their earliest Release if the countries
differ, otherwise by its date if the dates differ, as "Expanded edition
(+1 track, Japan)" and "Expanded edition (+1 track, United Kingdom)", or
"Deluxe edition (18 tracks, 2019-05-03)". Countries show as English names.
The user also asked for "+1 track" in the singular, and the same for "1
track". A name that is already unique is kept.

The implementer's own choice for when neither country nor date differs:
number the Editions after the first in earliest-Release order, as
"Expanded edition 2 (+1 track)".

Built in ticket [02](./02-name-and-order-derived-editions.md#answer), with
route tests for different countries, the same country with different
dates, the number fallback and "+1 track".
