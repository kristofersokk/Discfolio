# 06: Show in search what is already saved

**Type:** implementation

**What to build:** Search results do not say whether an Album is in the Library or on the Wishlist. The [spec](../spec.md) ("'On Wishlist' badges in search … still count a wish at any level") and [03](./03-wish-for-an-album.md) assume that they do, but an Album in the results has only the badge with its type, and never had another. Only the Artist page shows "In Library" and "On Wishlist". Found while building 03.

To decide: whether Album results get the Artist page's badges, or the spec and the open criterion of 03 drop them. Badges in search are a new part of its design, so they need the user's choice.

**Blocked by:** None

**Status:** needs-triage

- [ ] An Album in the search results shows whether it is in the Library and on the Wishlist, counting a wish at any level, or the spec no longer says so.
