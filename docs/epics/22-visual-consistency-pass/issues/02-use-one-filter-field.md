# 02: Use one filter field

**Type:** implementation

**What to build:** One filter-field molecule with a label, an input and a placeholder saying what it searches is used on Library, Wishlist, the Releases list and the Artist page, with labels on one baseline beside the sort select.

**Blocked by:** None

**Status:** resolved

- [x] Every filter has a placeholder.
- [x] A browser test checks the Artist page label baselines match.
- [x] Screenshots at 1280 and 390 wide are attached to the Answer.

## Answer

`FilterField` and `SortField` in `src/components/molecules/browse-field.tsx` replace the filter and sort markup of the Library, Wishlist, Releases list and Artist page. They share one frame (label above a control of one height), so their labels and controls line up in any grid, and `className` places them. The sort label is always "Sort by". The labels and placeholders are:

| Page          | Label              | Placeholder               |
| ------------- | ------------------ | ------------------------- |
| Library       | Filter Library     | Album, artist, or edition |
| Wishlist      | Filter Wishlist    | Album, artist, or edition |
| Artist page   | Filter discography | Title or artist           |
| Releases list | Filter Releases    | Title, country, or date   |

Each page keeps its own layout of the two fields; ticket 06 changes the Library and Wishlist one. The Search form's field is a search, not a filter, and is unchanged. The component gallery shows the pair. The placeholder has a contrast of 6.0:1.

Tests seen failing, all through `tests/support/filter-row.ts`: the Library and Wishlist, Releases list and gallery tests timed out waiting for the new labels, and the Artist page test found no placeholder. With the old bottom alignment and unequal control heights put back, the Artist page test failed on its baselines (`label y 698.77 and 699.77`).

Screenshots from the demo:

- Library: [1280](../screenshots/22-02/22-02-library-1280.png), [390](../screenshots/22-02/22-02-library-390.png)
- Wishlist: [1280](../screenshots/22-02/22-02-wishlist-1280.png), [390](../screenshots/22-02/22-02-wishlist-390.png)
- Artist page: [1280](../screenshots/22-02/22-02-artist-1280.png), [390](../screenshots/22-02/22-02-artist-390.png)
- Releases list: [1280](../screenshots/22-02/22-02-releases-1280.png), [390](../screenshots/22-02/22-02-releases-390.png)
