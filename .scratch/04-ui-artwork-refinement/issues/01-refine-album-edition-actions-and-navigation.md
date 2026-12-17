# 01: Refine Album and Edition actions and navigation

**Type:** implementation

**What to build:** Give collectors an artwork-led Album detail view and compact, predictable controls for managing Album and Edition membership in the Library and Wishlist.

**Blocked by:** None (can start immediately).

**Status:** resolved

- [x] Present a responsive Album hero with artwork, identity, year, and collection actions; use a subtle theme-based gradient and stack the content on narrow screens.
- [x] Replace collection action combinations with independent, borderless circular Library and Wishlist controls at Album and Edition scope; use filled membership states and accessible names, with hover/focus tooltips for icon-only hero actions.
- [x] Preserve add, edit, and confirmed removal behavior; provide circular, keyboard-operable Album and Edition menus with existing management options, dismissal, and focus restoration.
- [x] Replace detail breadcrumbs with a Back control that preserves in-app context and navigation state, falls back to Search on direct entry, and never returns to unrelated external history.
- [x] Preserve collection semantics and verify keyboard, screen-reader, focus, and responsive behavior.

## Answer

Implemented the responsive Album hero, independent Album/Edition membership
actions, accessible menus, and safe Back links. Search return links preserve
the selected tab and search inputs and restore results; Artist and filtered
Library context are retained, and direct entries fall back to Search. Review
also added coverage for an active Format filter on an empty Library.
