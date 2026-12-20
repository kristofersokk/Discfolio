# 01: Share the format selector with the Library and Wishlist, and require UI review

**Type:** implementation

**What to build:** The segmented format selector above the Releases list becomes one shared component, and the Library and Wishlist format filter uses it, styled to fit those pages but behaving the same. The filter keeps its value in the URL and offers Unknown only when something has an unknown Format. The conventions gain the rule that every UI change is reviewed in demo mode at desktop and mobile widths, with Playwright screenshots attached to the issue before it is resolved.

**Blocked by:** None (can start immediately). Epic 11 must be resolved first.

**Status:** ready-for-agent

- [ ] Extract the shared selector from the base-ui tabs control: single choice of All, the known Formats and an optional Unknown; it takes options, selected value, change handler, accessible label and a look variant.
- [ ] The Releases list and the Library and Wishlist filter both use it; the old Library filter markup and its separate format option list are removed.
- [ ] URL-backed filter state is kept; Unknown appears only when an item has an unknown Format.
- [ ] Copy and wish Format checkboxes are unchanged.
- [ ] Browser tests: the Library and Wishlist filter filters the collection and keeps its value in the URL; the selector works with the keyboard.
- [ ] Add the UI review rule to the conventions.
- [ ] Demo-mode screenshots at desktop and mobile widths recorded in the Answer.
