# 09: Keep sidebar counts stable

**Type:** implementation

**Status:** ready-for-agent

**What to build:** Keep Library and Wishlist sidebar counts as stable
distinct-Album counts across navigation and collection changes. Loading and
error states must remain distinguishable from zero.

**Blocked by:** 02: Record Edition selections in Library and Wishlist, 08: Add scoped Album and Edition actions

- [ ] Library and Wishlist counts count distinct Albums.
- [ ] Multiple Editions and Copies do not inflate a count.
- [ ] Counts remain visible instead of repeatedly returning to loading during
  navigation or refresh.
- [ ] Counts refresh after successful membership changes.
- [ ] Initial loading, unavailable, and genuine zero are distinct.
- [ ] Count updates remain accurate after Album and Edition scoped operations.
