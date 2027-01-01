# 06: Show in search what is already saved

**Type:** implementation

**What to build:** Search results do not say whether an Album is in the Library or on the Wishlist. The [spec](../spec.md) ("'On Wishlist' badges in search … still count a wish at any level") and [03](./03-wish-for-an-album.md) assume that they do, but an Album in the results has only the badge with its type, and never had another. Only the Artist page shows "In Library" and "On Wishlist". Found while building 03.

To decide: whether Album results get the Artist page's badges, or the spec and the open criterion of 03 drop them. Badges in search are a new part of its design, so they need the user's choice.

**Blocked by:** None

**Status:** resolved

- [x] An Album in the Search page's results shows "In Library" when it is in the Library and "On Wishlist" when it is on the Wishlist, as under Design. Artist results show neither.
- [x] A wish at any level counts: for the Album, one of its Editions or one of its Releases.
- [x] The Artist page's Album cards show the same badges in the same colours.
- [x] Both pages use one shared component for the two badges, and `/gallery` shows it in all its variants.
- [x] While it is not known which Albums are saved, neither page shows anything in the badges' place: the Artist page's badge Skeleton (`SavedStatusSkeleton`) goes.
- [x] The Artist page's "Saved-only" badge stays neutral, as it is today.
- [x] When it cannot be loaded which Albums are saved, Search shows the Artist page's message and "Retry saved albums" button, in the same look, above the Album results. The message is always a readable sentence, never the browser's own.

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

## Answer

`SavedBadges` (`src/components/molecules/saved-badges.tsx`) shows the two badges
on both pages. `src/app/saved-albums.tsx` loads the Library and Wishlist for
both (`useSavedAlbums`) and has the message with "Retry saved albums". The
Artist page's `request`, which gives the readable sentence, moved unchanged to
`src/app/request.ts`, where
[46/05](../../46-catalog-and-artwork-follow-ups/issues/05-say-something-readable-when-a-request-fails.md)
can take it up. The demo page links to a search with saved Albums.

- Search: [1280 wide](../screenshots/41-06/built-search-1280.png), [390 wide](../screenshots/41-06/built-search-390.png)
- Search, failed: [1280 wide](../screenshots/41-06/built-search-failed-1280.png), [390 wide](../screenshots/41-06/built-search-failed-390.png)
- Artist page: [1280 wide](../screenshots/41-06/built-artist-page-1280.png), [390 wide](../screenshots/41-06/built-artist-page-390.png)
- Artist page, failed: [1280 wide](../screenshots/41-06/built-artist-page-failed-1280.png), [390 wide](../screenshots/41-06/built-artist-page-failed-390.png)

On the two pictures of the Artist page without a failure, which Albums are saved
is made up, to show every state. The failures are made by the shot tool.

### Settled here

- **Loading again:** once the saved Albums have loaded, their badges stay while
  they load again, such as when a page is returned to, and after a failure. The
  Skeleton kept that room before; without it the cards would shrink and grow each
  time. A badge can so be out of date until the new answer arrives.
- **When the message shows in Search:** only with Album results, as it is about
  them. Badges of the list that did load show beside it.
- **The button is `filled`** in Search too, for the same look, although it is not
  in an outlined box there, where the UI conventions ask for `outline`.
- **Retry in Search** loads only the saved Albums, moves the focus to the line with
  the number of Albums, and announces the loading to screen readers. Before a
  Retry nothing is announced.
- **Narrow cards:** the badges go on a second line where they do not fit. At 1280
  wide the two fit the Artist page's new, narrower cards only without the margin
  that followed the last badge, so that margin is gone.

### Tests

Seen failing:

- `saved-badges-browser`, before the code: no badges on either page, two Skeletons
  on the Artist page where none should be, and no "Retry saved albums" in Search.
  Later, two badges on two lines at 1280 on the Artist page.
- With the behaviour taken out: known badges that go while they load again, the
  message without results, the focus after Retry, and the Wishlist colour (also in
  `component-gallery-browser`).

Changed: `artist-browser` expected one Skeleton in a card while the saved state
loads, and now expects none, as the design asks. `demo-page-browser` expects one
more link. No test was removed or weakened.

**Changed when the epic was finished:** at 1280 wide the two badges of a card on the
Artist page were on two lines on Linux, where the text is 2 px wider, so the gap
between badges is 4 px now, not 5.6. Seen failing on Linux: "the Artist page" in
`saved-badges-browser`.

## Comments

> _This was generated by AI during triage._

2027-01-01: Decided with the user: Album results on the Search page show whether the Album is in the Library and on the Wishlist, counting a wish at any level, as the spec says. Artist results have no such state. Two designs are chosen between in a design round before it is built.
