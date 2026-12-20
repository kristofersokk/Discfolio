# 07: Improve operation feedback and dialogs

**Type:** implementation

**What to build:** Give collectors concise, accessible feedback and clear recovery actions when an operation succeeds, is in progress, or fails.

**Blocked by:** None (can start immediately).

**Status:** resolved

- [x] Report successful operations and errors in concise toasts without hiding failures or replacing actionable retry controls.
- [x] Keep validation errors beside their fields and provide accessible loading, incomplete, empty, and operation-status announcements.
- [x] Make dialog text inputs visibly identifiable before focus, including any New Edition name field in a dialog, without relying on placeholder text.
- [x] Make dialog actions consistently spaced, keyboard-operable, and accessible, with correct focus management and restoration.
- [x] Style horizontal and vertical scrollbars consistently without compromising native scrolling or contrast.
- [x] Preserve responsive layouts and update directly conflicting project guidance.
- [x] Add focused tests for success and error feedback, field validation, retries, dialog keyboard/focus behavior, and status announcements; inspect unfocused inputs at desktop and mobile widths.

## Answer

Implemented in commits `407ee0e` through `053d8f2`: accessible operation toasts
and recovery feedback, dialog validation and focus behavior, consistent
scrollbars, and focused browser coverage. Checks passed: full test suite (77),
lint, typecheck, formatting, and production build. Integration tip
`6d97414` is merged.
