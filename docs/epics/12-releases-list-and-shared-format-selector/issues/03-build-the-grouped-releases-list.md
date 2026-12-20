# 03: Build the Releases list grouped by Edition

**Type:** implementation

**What to build:** The album page's Releases list follows the chosen design: Releases are grouped under collapsible Edition headers showing the Edition name, track count and Formats, in the spec 11 Edition order. Rows show the details that tell pressings apart, with less important details behind the source menu or an expandable area. The format selector, search and sort work over the grouped list, an empty result says which filter hid everything, and the list works on a phone, with a keyboard and with a screen reader.

**Blocked by:** 02: Prototype Releases list variants for the user to choose from.

**Status:** ready-for-agent

- [ ] Implement the variant recorded in ticket 02; delete all throwaway code.
- [ ] Status, data quality, barcode, per-disc track counts and notes move to the metadata table or an expandable area.
- [ ] Edition groups are collapsible and keyboard-accessible.
- [ ] Browser tests: Releases appear under their Edition headers; the format selector filters the grouped list and search and sort still work with it; the empty-filter message names the filter.
- [ ] Demo-mode screenshots at desktop and mobile widths recorded in the Answer.
