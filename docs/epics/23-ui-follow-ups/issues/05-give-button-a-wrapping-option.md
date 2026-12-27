# 05: Give Button a wrapping option

**Type:** design

**What to build:** The work of [18/14](../../18-shared-components-and-buttons/issues/14-give-button-a-wrapping-option.md). `src/app/search/search.tsx` (five places) and `src/app/artists/[id]/discography.tsx` paste `h-auto min-h-9 max-w-full min-w-0 whitespace-normal py-2` on a `Button`, a de facto wrapping size outside the shared component. Choose with the user in a design round how a Button wraps long text (an option such as `wrap`, or a size), add it to Button and the component gallery, and delete the pasted classes.

**Blocked by:** None

**Status:** resolved

- [x] The user's approved design is recorded in the Answer, with screenshots at 1280 and 390 wide.
- [x] The pasted overrides are gone from `search.tsx` and `discography.tsx`.

## Answer

The user chose candidate A (2026-12-27): a Button that wraps its text is centred, with tighter lines, more padding and balanced line lengths.

It is `wrap` on `Button`, at the `sm`, `md` and `lg` sizes; icon sizes ignore it and `inherit` already wraps. The size's height becomes a least height. While the label takes more than one line, the Button carries `data-wrapped`, which gives it 1.25 line height and the roomier padding (0.45, 0.6 and 0.75rem; the sheet showed `md`). CSS alone cannot do that: the chosen padding on every wrapping Button would make a one-line one 38.7px high instead of 36px, so a `ResizeObserver` on the label sets the attribute. A one-line label therefore looks as without `wrap`.

With `pending`, the Spinner stays before the label, at the left of the whole text block, and the size does not change.

Search's two "Load more" buttons use it. `discography.tsx` no longer had the pasted classes: epic 20 had already removed those buttons. No other override of this kind is left in `src/`.

Seen failing first: `tests/button.test.ts` found no `min-h-8` on a wrapping Button; `tests/component-gallery-browser.app.test.ts` failed with "sm wraps", and later with a one-line wrapping label's line height of 15px where a normal Button has 16px.

Screenshots from the demo: the gallery's Wrapping group at [1280](../screenshots/23-05/23-05-gallery-1280.png) and [390](../screenshots/23-05/23-05-gallery-390.png), and Search's one-line "Load more albums" at [1280](../screenshots/23-05/23-05-search-1280.png) and [390](../screenshots/23-05/23-05-search-390.png). The demo's results have one page, so the Search screenshots were taken with a second page faked in the response.
