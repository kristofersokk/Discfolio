# 08: Show and move a Copy whose Release moved

**Type:** implementation

**What to build:** The fix for [24/18](../../24-catalog-and-edition-correctness/issues/18-show-a-copy-whose-release-moved-to-another-album.md). Build the design chosen in 01. An exact Release counts as owned or wanted in the Album that lists it now, also when its Copy or wish is still in the old Album, and "Move here" brings the entry over. See the [spec](../spec.md).

**Blocked by:** 01, 02

**Status:** ready-for-agent

- [ ] The new Album's Release row and the collection dialog show that the Release is in the Library or on the Wishlist under the old Album, and offer "Move here".
- [ ] The server refuses to add or wish for that Release in the new Album, whichever way the request comes.
- [ ] "Move here" moves every Copy and the wish that name the Release to its Edition in the new Album in one write, with their `dateAdded`. If the Release then has both a Copy and a wish, the wish is removed, as the glossary's rule asks.
- [ ] The old Album's Edition card says that a Copy or wish names a Release now listed under the new Album, with a link to it, also when the Edition still has other Releases.
- [ ] The demo has an Album in each of the two states.
