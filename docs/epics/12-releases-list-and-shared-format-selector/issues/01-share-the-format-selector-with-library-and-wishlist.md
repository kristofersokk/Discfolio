# 01: Share the format selector with the Library and Wishlist, and require UI review

**Type:** implementation

**What to build:** The segmented format selector above the Releases list becomes one shared component, and the Library and Wishlist format filter uses it, styled to fit those pages but behaving the same. The filter keeps its value in the URL and offers Unknown only when something has an unknown Format. The conventions gain the rule that every UI change is reviewed in demo mode at desktop and mobile widths, with Playwright screenshots attached to the issue before it is resolved.

**Blocked by:** None (can start immediately). Epic 11 must be resolved first.

**Status:** resolved

- [x] Extract the shared selector from the base-ui tabs control: single choice of All, the known Formats and an optional Unknown; it takes options, selected value, change handler, accessible label and a look variant.
- [x] The Releases list and the Library and Wishlist filter both use it; the old Library filter markup and its separate format option list are removed.
- [x] URL-backed filter state is kept; Unknown appears only when an item has an unknown Format.
- [x] Copy and wish Format checkboxes are unchanged.
- [x] Browser tests: the Library and Wishlist filter filters the collection and keeps its value in the URL; the selector works with the keyboard.
- [x] Add the UI review rule to the conventions.
- [x] Demo-mode screenshots at desktop and mobile widths recorded in the Answer.

## Answer

- Design round: three throwaway looks for the Library and Wishlist filter were
  prototyped in demo mode and shown as cropped, outlined screenshots at desktop
  and mobile widths: A, the Releases-list segmented track under a Format
  heading; B, underlined text tabs across the page; C, one shaded borderless
  panel holding borderless Format pills, search and sort. The user chose C.
  The prototype was committed as a throwaway and reverted.
- `FormatSelector` in `src/app/format-selector.tsx` is the shared selector,
  extracted from the Releases-list base-ui tabs. It takes the options, the
  selected value, a change handler, an accessible label and a look:
  `segmented` (the Releases list and the Edition picker's Release list,
  unchanged) or `pills` (Library and Wishlist, with a visible Format label
  naming the tab list). `formatFilterOptions` builds All, the known Formats
  and, when wanted, Unknown. The old Library radio markup, its CSS and its
  separate Format option list are gone.
- Library and Wishlist keep the Format in the URL; Unknown appears only when an
  item has an unknown Format or the URL asks for it. Arrow, Home and End keys
  move between Formats. The Copy and wish Format checkboxes are unchanged.
- The conventions gain the UI review rule: every UI change is checked in
  `npm run demo` at desktop and mobile widths with cropped, outlined
  Playwright screenshots in the issue's Answer; step 4 of a design round now
  points to it.
- The Library and Wishlist browser test covers filtering, the URL value across
  reload and history, Unknown only on the Library, and keyboard use.
- Final demo-mode review screenshots (the changed control outlined in red):
    - Library: `C:\Users\krist\AppData\Local\Temp\claude\s\148578196531\scratchpad\12-01\12-01-final-library-desktop.png`,
      `C:\Users\krist\AppData\Local\Temp\claude\s\148578196531\scratchpad\12-01\12-01-final-library-mobile.png`
    - Wishlist: `C:\Users\krist\AppData\Local\Temp\claude\s\148578196531\scratchpad\12-01\12-01-final-wishlist-desktop.png`,
      `C:\Users\krist\AppData\Local\Temp\claude\s\148578196531\scratchpad\12-01\12-01-final-wishlist-mobile.png`
    - Releases-list selector, unchanged:
      `C:\Users\krist\AppData\Local\Temp\claude\s\148578196531\scratchpad\12-01\12-01-final-releases-list-selector-unchanged-desktop.png`,
      `C:\Users\krist\AppData\Local\Temp\claude\s\148578196531\scratchpad\12-01\12-01-final-releases-list-selector-unchanged-mobile.png`
    - Design round candidates: `C:\Users\krist\AppData\Local\Temp\claude\s\148578196531\scratchpad\12-01\12-01-r1-{before,a,b,c}-*.png`
