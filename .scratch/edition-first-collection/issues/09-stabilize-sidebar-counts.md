# 09: Keep sidebar counts stable

**Type:** implementation

**Status:** resolved

**What to build:** Keep Library and Wishlist sidebar counts as stable
distinct-Album counts across navigation and collection changes. Loading and
error states must remain distinguishable from zero.

**Blocked by:** 02: Record Edition selections in Library and Wishlist, 08: Add scoped Album and Edition actions

- [x] Library and Wishlist counts count distinct Albums.
- [x] Multiple Editions and Copies do not inflate a count.
- [x] Counts remain visible instead of repeatedly returning to loading during
      navigation or refresh.
- [x] Counts refresh after successful membership changes.
- [x] Initial loading, unavailable, and genuine zero are distinct.
- [x] Count updates remain accurate after Album and Edition scoped operations.

## Answer

Library and Wishlist counts continue to count distinct Album IDs, regardless of
how many Editions or Copies appear in either list. The persistent root-layout
navigation now loads counts on mount instead of restarting on every pathname
change, and refreshes preserve the last visible state while new data is loaded.
Successful membership-change events still update the counts; loading, an
unavailable response, and a genuine zero remain distinct.

The browser regression covers multiple Edition/Copy entries for one Album,
client navigation, a delayed count refresh, Wishlist additions, and scoped
Edition and Album removals.
