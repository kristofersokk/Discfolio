# 03: Put the Artist and discography in cards

**Type:** implementation

**What to build:** The Artist page in the layout chosen in 01, without the description, which 04 adds. The Skeleton above the filter goes. See the [spec](../spec.md).

**Blocked by:** 01, 02

**Status:** ready-for-agent

- [ ] The Artist card holds the image with its credit, the name, the three-dot menu and the details, and the second card holds the discography, as chosen in 01.
- [ ] An Artist without an image, one known only from saved Albums and one that could not be loaded have a fitting layout.
- [ ] While loading, Skeletons have the layout of what they stand for, and none stands for the status line. Loading is still announced, and messages and Retry work as before, focus included.
- [ ] Nothing breaks or scrolls sideways at 390, 768 and 1280 wide, or at 1280 wide with 32px root text. The card follows its own width, not the window's.
- [ ] Returning from an Album still restores the scroll position.
- [ ] The Album card Skeletons have square artwork of the cards' real size (5rem), here and on the Search page. Today they are wider, because `.browse-results .album-card > span { flex: 1 1 5rem }` in `src/app/globals.css` also matches the artwork Skeleton, which is a `span`, and outweighs `.browse-art-skeleton`'s `flex: 0 0 auto`.
