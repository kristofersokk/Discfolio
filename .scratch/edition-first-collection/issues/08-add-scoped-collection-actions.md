# 08: Add scoped Album and Edition actions

**Type:** implementation

**Status:** resolved

**What to build:** Add clearly scoped collection controls for Albums and
Editions. Aggregate icons reflect any membership for the corresponding list;
inactive icons open add workflows, active icons remove only the scoped list,
and secondary operations live in three-dot menus.

**Blocked by:** 03: Optionally select exact Releases, 04: Preserve independent Copies and Wishlist desires

- [x] Album Library and Wishlist icons reflect aggregate membership.
- [x] Active and inactive states are distinguishable without color alone.
- [x] Inactive Album icons open the corresponding Edition-first add workflow.
- [x] Active Album icons remove only the selected list.
- [x] Active Edition icons remove only that Edition's membership.
- [x] Secondary Album and Edition operations live in scoped three-dot menus.
- [x] Menus support editing individual Library or Wishlist selections and exact
      Release choices.
- [x] Removing multiple entries or Copies requires confirmation.
- [x] Removing the last collection entry warns about local collection metadata
      and artwork deletion.
- [x] Ordinary catalog cache remains retained after collection removal.

## Comments

The scoped actions are implemented and covered by focused API and browser
tests. The issue remains claimed pending the required issue review and
accessibility spot-check.

## Answer

Album and Edition controls now reflect aggregate and scoped membership, open
Edition-first workflows, and provide scoped editing/removal menus with
confirmation for destructive multi-entry changes.
