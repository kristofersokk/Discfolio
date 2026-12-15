# 10: Animate dynamic lists accessibly

**What to build:** Help collectors follow items entering, leaving, or moving in visible lists through restrained motion that never gets in the way.

**Blocked by:** 04: Refine Library and Wishlist browsing; 05: Refine Search and Artist browsing; 07: Focus named Edition workflows; 09: Make catalog Releases expandable.

**Status:** resolved

- [x] Add AutoAnimate to suitable dynamic collection grids, Search results, Artist discographies, and Edition or Release lists where items actually enter, leave, or reorder; retain stable item identity and mounted containers where needed.
- [x] Use subtle hover and focus transitions without requiring hover to access actions. Respect `prefers-reduced-motion` for both list and CSS motion.
- [x] Never delay persistence, loading or error feedback, focus, or navigation for animation. Preserve selection and focus as lists update.
- [x] Verify observable list changes, stable focus and selection, reduced-motion behavior, and immediate interaction using controlled browser workflows without asserting animation-library internals.

## Answer

Added AutoAnimate to the Library/Wishlist grids, Search results, Artist
discographies, named Edition cards, and saved Release lists, using stable
domain IDs and a shared 160ms motion setting. AutoAnimate suppresses list
motion for `prefers-reduced-motion`; CSS hover/focus transitions are similarly
gated. Browser workflows verify reduced-motion styling, list changes, retained
search focus and text selection, and animated removal completion.

The medium standards/spec review found and fixed no remaining issues. Validation
passed: `npm test` (40 tests), `npm run build`, `npm run lint`,
`npm run typecheck`, and `npm run format:check`.
