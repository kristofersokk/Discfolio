# 04: Preserve independent Copies and Wishlist desires

**Type:** implementation

**Status:** resolved

**What to build:** Persist individual owned Copies and independent Wishlist
desires. Ordinary edits must disclose and preserve existing Copy multiplicity,
while removing a specific Release must explain that it removes all of that
Release's Copies.

**Blocked by:** 02: Record Edition selections in Library and Wishlist, 03: Optionally select exact Releases

- [x] Owned Copies are persisted independently for Edition and exact-Release
      selections.
- [x] Editing a selection creates one Copy per ordinary new selection and never
      silently collapses existing multiplicity.
- [x] Existing multiple Copies are disclosed before an edit.
- [x] Wishlist entries remain independent desires rather than Copy records.
- [x] The same Edition or Release can exist in both Library and Wishlist.
- [x] Library addition offers optional removal of a matching wish.
- [x] Removing a Release exposes the scope of removing all of its Copies.

## Answer

Copies and Wishlist desires persist independently. Ordinary edits preserve
existing Copy multiplicity, and removing exact Releases explains and confirms
the scope of removing all associated Copies.
