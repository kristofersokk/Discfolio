# 07: Improve operation feedback and dialogs

**Type:** implementation

**What to build:** Give collectors concise, accessible feedback and clear recovery actions when an operation succeeds, is in progress, or fails.

**Blocked by:** None (can start immediately).

**Status:** ready-for-agent

- [ ] Report successful operations and errors in concise toasts without hiding failures or replacing actionable retry controls.
- [ ] Keep validation errors beside their fields and provide accessible loading, incomplete, empty, and operation-status announcements.
- [ ] Make dialog text inputs visibly identifiable before focus, including any New Edition name field in a dialog, without relying on placeholder text.
- [ ] Make dialog actions consistently spaced, keyboard-operable, and accessible, with correct focus management and restoration.
- [ ] Style horizontal and vertical scrollbars consistently without compromising native scrolling or contrast.
- [ ] Preserve responsive layouts and update directly conflicting project guidance.
- [ ] Add focused tests for success and error feedback, field validation, retries, dialog keyboard/focus behavior, and status announcements; inspect unfocused inputs at desktop and mobile widths.
