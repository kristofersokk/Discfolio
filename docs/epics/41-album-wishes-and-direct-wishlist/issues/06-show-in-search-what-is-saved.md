# 06: Show in search what is already saved

**Type:** implementation

**What to build:** Search results do not say whether an Album is in the Library or on the Wishlist. The [spec](../spec.md) ("'On Wishlist' badges in search … still count a wish at any level") and [03](./03-wish-for-an-album.md) assume that they do, but an Album in the results has only the badge with its type, and never had another. Only the Artist page shows "In Library" and "On Wishlist". Found while building 03.

To decide: whether Album results get the Artist page's badges, or the spec and the open criterion of 03 drop them. Badges in search are a new part of its design, so they need the user's choice.

**Blocked by:** None

**Status:** claimed

- [ ] An Album in the Search page's results shows "In Library" when it is in the Library and "On Wishlist" when it is on the Wishlist, as under Design. Artist results show neither.
- [ ] A wish at any level counts: for the Album, one of its Editions or one of its Releases.
- [ ] The Artist page's Album cards show the same badges in the same colours.
- [ ] Both pages use one shared component for the two badges, and `/gallery` shows it in all its variants.
- [ ] While it is not known which Albums are saved, neither page shows anything in the badges' place: the Artist page's badge Skeleton (`SavedStatusSkeleton`) goes.
- [ ] The Artist page's "Saved-only" badge stays neutral, as it is today.
- [ ] When it cannot be loaded which Albums are saved, Search shows the Artist page's message and "Retry saved albums" button, in the same look, above the Album results. The message is always a readable sentence, never the browser's own.

## Places, widths and longest texts

- **Places:** the Album results list on the Search page, and nowhere else. Artist results have no saved state. The Artist page's discography already has the badges and does not change.
- **Each card:** the cover (5rem), the title with the "Album" type chip after its last word, and the line with Artists and year. While results load, `BrowseCardSkeletons` stands in their place. The saved state comes from `/api/library` and `/api/wishlist`, requests of their own, so it can arrive after the results.
- **States:** in the Library, on the Wishlist (a wish at any level), both, neither, and still loading.
- **Widths:** the results are a grid of columns at least 19rem wide, so 1280 has several cards in a row and 390 one card per row. With enlarged text the details move below the cover.
- **Longest texts:** the new texts are fixed, "In Library" and "On Wishlist". The type chip is always "Album". A title from MusicBrainz has no length limit and wraps, as do the Artist names.

## Design

The user chose and approved this design on 2027-01-01, in two rounds of
prototypes: the Artist page's badges rather than small icons, then filled
rather than tinted ones. The prototypes are deleted. Build it on top of epic
42's new Artist page.

- **Wording:** "In Library" and "On Wishlist". No icon and no tooltip.
- **Place:** a row of their own under the line with Artists and year, on both pages (where the Artist page has its badges today). In Search the "Album" type chip stays after the title's last word, unchanged. A card with a badge is taller than one without.
- **Order:** "In Library", then "On Wishlist". On the Artist page "Saved-only" follows them.
- **Look:** the shape and size of today's `browse-badge` pill, filled, with no visible outline, like the gold "Any edition" chip on a Wishlist card.
    - "In Library": `bg-secondary` with `text-secondary-foreground` (Library green), text contrast 6.66:1.
    - "On Wishlist": `bg-wishlist` with `text-wishlist-foreground` (Wishlist gold), text contrast 7.58:1.
    - The fills against the card (`surface`) are 5.53:1 and 6.47:1. The ratios are computed from `theme.css`, not sampled from the pictures.
- **While the saved state is unknown:** nothing, on both pages. The badges appear when it arrives.
- **When it cannot be loaded** (the user's choice of 2027-01-01, after the pictures): Search does the same as the Artist page, with its message and "Retry saved albums" button in the same look, above the results.

Pictures:

- Search: [1280 wide](../screenshots/41-06/search-1280.png), [390 wide](../screenshots/41-06/search-390.png)
- Search, long title: [1280 wide](../screenshots/41-06/search-longest-title-1280.png), [390 wide](../screenshots/41-06/search-longest-title-390.png)
- Artist page: [1280 wide](../screenshots/41-06/artist-page-1280.png), [390 wide](../screenshots/41-06/artist-page-390.png)

Made up in the pictures: which Albums are saved is set by the card's position (first in the Library, second on the Wishlist, third both, the rest neither), the long title replaces the third card's own, and the covers are the demo's placeholders. The Artist page pictured is the one before epic 42's new layout.

Not shown: a failed Library or Wishlist request, 32px root text, tablet width, and a card's hover and focus.

## Comments

> _This was generated by AI during triage._

2027-01-01: Decided with the user: Album results on the Search page show whether the Album is in the Library and on the Wishlist, counting a wish at any level, as the spec says. Artist results have no such state. Two designs are chosen between in a design round before it is built.
