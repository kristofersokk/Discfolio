# 04: Preserve independent Copies and Wishlist desires

**Type:** implementation

**Status:** ready-for-agent

**What to build:** Persist individual owned Copies and independent Wishlist
desires. Ordinary edits must disclose and preserve existing Copy multiplicity,
while removing a specific Release must explain that it removes all of that
Release's Copies.

**Blocked by:** 02: Record Edition selections in Library and Wishlist, 03: Optionally select exact Releases

- [ ] Owned Copies are persisted independently for Edition and exact-Release
      selections.
- [ ] Editing a selection creates one Copy per ordinary new selection and never
      silently collapses existing multiplicity.
- [ ] Existing multiple Copies are disclosed before an edit.
- [ ] Wishlist entries remain independent desires rather than Copy records.
- [ ] The same Edition or Release can exist in both Library and Wishlist.
- [ ] Library addition offers optional removal of a matching wish.
- [ ] Removing a Release exposes the scope of removing all of its Copies.
