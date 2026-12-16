# 02: Filter Library by owned Format

**Type:** implementation

**What to build:** Let collectors narrow Library Albums by the Formats of their owned Copies without changing collection counts or Wishlist behavior.

**Blocked by:** None (can start immediately).

**Status:** claimed

- [ ] Provide a single-select Format filter above the Library grid, defaulting to All formats and retaining the selection in the URL for Back navigation.
- [ ] Include available owned Formats and an Unknown option when applicable; match Albums by Copies and show only matching Edition names while a filter is active.
- [ ] Treat an Edition with both known and unknown-Format Copies as matching both filters, and show a distinct no-matches state with a way back to All formats.
- [ ] Remove Format text from Library cards while retaining Edition names; leave Wishlist Format details unchanged and do not add a Wishlist filter.
- [ ] Keep navigation counts based on all distinct Albums, independent of the active filter, and accurately distinguish unknown Copies from Editions that also have known Formats.
