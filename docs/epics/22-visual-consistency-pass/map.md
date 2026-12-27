# 22: Visual consistency pass — issue map

## Decisions-so-far

- The [spec](./spec.md) defines the scope.
- 04 waits for 01 and 02 because they change the Artist page; 05 waits for 02 because both change the Releases list header; 06 waits for 02 because both change the Library and Wishlist controls.
- [01](./issues/01-use-one-back-link.md): One shared BackLink returns to the previous page through a nested returnTo in the URL, and to the Library without one
- [02](./issues/02-use-one-filter-field.md): One FilterField and one SortField, always labelled "Sort by", serve the Library, Wishlist, Artist page and Releases list
- [03](./issues/03-even-library-and-wishlist-cards.md): Library and Wishlist cards show Edition and Format in even rows, with titles cut to two lines; only the Library has an Unknown chip
- [04](./issues/04-tidy-the-artist-and-search-pages.md): Artist page cards name the Artists only for an Album by several; a complete discography shows no status line; the Search form is as wide as its results, with the button beside the field above phone width
- [05](./issues/05-fix-the-album-page-phone-layout.md): On phones the Edition panels keep the page inset with the Release count on the name's line, and the shared format tabs fade with a chevron on each side that hides more
- [06](./issues/06-fit-the-browse-controls-at-any-width.md): The browse controls follow the width of their panel: fields side by side below the pills, below each other when narrow, and one row when wide
- [07](./issues/07-show-more-tabs-in-the-release-picker-on-wide-screens.md): The format tabs fade with a chevron wherever they do not fit, at any window width.
- [08](./issues/08-show-the-browse-controls-while-the-list-loads.md): While a list loads, a Skeleton of the controls and the result count keeps their space; a cookie remembers whether the Library needs room for the Unknown pill
- [09](./issues/09-line-up-the-control-labels-and-card-lines.md): The control labels are level in one row, an Edition line wraps before its dot, and the sort text starts where the filter text does

## Issue order

| Ticket                                                                                                                                | Blocked by | Status       |
| ------------------------------------------------------------------------------------------------------------------------------------- | ---------- | ------------ |
| [01: Use one back link](./issues/01-use-one-back-link.md)                                                                             | None       | resolved     |
| [02: Use one filter field](./issues/02-use-one-filter-field.md)                                                                       | None       | resolved     |
| [03: Even Library and Wishlist cards](./issues/03-even-library-and-wishlist-cards.md)                                                 | None       | resolved     |
| [04: Tidy the Artist and Search pages](./issues/04-tidy-the-artist-and-search-pages.md)                                               | 01, 02     | resolved     |
| [05: Fix the Album page phone layout](./issues/05-fix-the-album-page-phone-layout.md)                                                 | 02         | resolved     |
| [06: Fit the browse controls at any width](./issues/06-fit-the-browse-controls-at-any-width.md)                                       | 02         | resolved     |
| [07: Show more tabs in the Release picker on wide screens](./issues/07-show-more-tabs-in-the-release-picker-on-wide-screens.md)       | 05         | resolved     |
| [08: Show the browse controls while the list loads](./issues/08-show-the-browse-controls-while-the-list-loads.md)                     | 06         | resolved     |
| [09: Line up the control labels and card lines](./issues/09-line-up-the-control-labels-and-card-lines.md)                             | 06         | resolved     |
| [10: Fit the Album panel at tablet width and with large text](./issues/10-fit-the-album-panel-at-tablet-width-and-with-large-text.md) | None       | needs-triage |
