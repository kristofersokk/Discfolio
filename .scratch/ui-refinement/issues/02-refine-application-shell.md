# 02: Refine the application shell

**What to build:** Give collectors a recognizable Discfolio identity and clear, compact navigation on desktop and mobile.

**Blocked by:** 01: Integrate shadcn/ui with Base UI.

**Status:** resolved

- [x] Show an original, simple record-inspired mark and wordmark, retaining the warm, artwork-led visual character.
- [x] Provide consistently styled Library, Wishlist, and Search links with recognizable icons, text labels, and clear current-page indication. Decorative icons must not duplicate accessible names.
- [x] Keep all navigation targets discoverable and keyboard operable on desktop and mobile, including space for the independently delivered list counts.
- [x] Verify representative layouts at 320px, 768px, 1280px, and 200% zoom without unintended horizontal overflow; check focus and contrast of at least 4.5:1 for normal text and 3:1 for large text and necessary non-text indicators.

## Answer

Added a record mark, wordmark, and always-visible responsive icon-and-label
navigation with a current-page indicator. Links wrap on narrow screens and
leave room for the counts in ticket 03.

The controlled browser test checks navigation, keyboard activation, focus,
current-page semantics, active-link contrast, and overflow at the requested
widths and zoom. Shell foreground/surface, brand/background, and brand/surface
contrast ratios are 12.67:1, 10.71:1, and 8.87:1 respectively. The full test
suite, production build, lint, formatting, and typecheck passed. A screen-reader
spot check was not available in this environment.
