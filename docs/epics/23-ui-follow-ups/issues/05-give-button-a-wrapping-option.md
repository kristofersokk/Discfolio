# 05: Give Button a wrapping option

**Type:** design

**What to build:** The work of [18/14](../../18-shared-components-and-buttons/issues/14-give-button-a-wrapping-option.md). `src/app/search/search.tsx` (five places) and `src/app/artists/[id]/discography.tsx` paste `h-auto min-h-9 max-w-full min-w-0 whitespace-normal py-2` on a `Button`, a de facto wrapping size outside the shared component. Choose with the user in a design round how a Button wraps long text (an option such as `wrap`, or a size), add it to Button and the component gallery, and delete the pasted classes.

**Blocked by:** None

**Status:** resolved

- [x] The user's approved design is recorded in the Answer, with screenshots at 1280 and 390 wide.
- [x] The pasted overrides are gone from `search.tsx` and `discography.tsx`.

## Answer

The user chose candidate A (2026-12-27): a Button that wraps its text is centred, with tighter lines, more padding and balanced line lengths.

It is `wrap` on `Button`, at the `sm`, `md` and `lg` sizes; icon sizes ignore it and `inherit` already wraps. The size's height becomes a least height, with 1.25 line height and vertical padding of 0.45rem (`sm`), 0.5rem (`md`) and 0.75rem (`lg`).

The `md` padding is 0.1rem (1.6px) less at the top and bottom than on the sheet (0.6rem): with that, a one-line label made the Button 38.7px high instead of 36px. Padding that depends on whether the label wraps needs JavaScript in every wrapping Button, which is too much for under 3px, so it is CSS only. A one-line label now gives exactly a normal Button's height; its text may sit 1px differently.

| Size | One line | Two lines |
| ---- | -------- | --------- |
| `sm` | 32px     | 46.4px    |
| `md` | 36px     | 53px      |
| `lg` | 44px     | 61px      |

With `pending`, the Spinner stays before the label, at the left of the whole text block, and the size does not change.

Search's two "Load more" buttons use it. `discography.tsx` no longer had the pasted classes: epic 20 had already removed those buttons. No other override of this kind is left in `src/`.

Seen failing first: `tests/button.test.ts` found no `min-h-8` on a wrapping Button and `tests/component-gallery-browser.app.test.ts` failed with "sm wraps". For the CSS-only padding, the gallery test failed with "md padding" and the unit test on the missing `leading-tight`.

Screenshots from the demo: the gallery's Wrapping group at [1280](../screenshots/23-05/23-05-gallery-1280.png) and [390](../screenshots/23-05/23-05-gallery-390.png), and Search's one-line "Load more albums" at [1280](../screenshots/23-05/23-05-search-1280.png) and [390](../screenshots/23-05/23-05-search-390.png). The demo's results have one page, so the Search screenshots were taken with a second page faked in the response.
