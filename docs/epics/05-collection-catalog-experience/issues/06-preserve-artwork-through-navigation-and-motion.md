# 06: Preserve artwork through navigation and motion

**Type:** implementation

**What to build:** Keep artwork changes calm and accurate as collectors navigate, without showing a prior image as though it were the requested replacement.

**Blocked by:** None (can start immediately).

**Status:** resolved

- [x] Keep the currently displayed image until its replacement is ready, then crossfade; after a definitive failure show the correct placeholder or retry state.
- [x] Carry artwork displayed on a collection card into Album navigation without silently choosing an Edition or implying that another Edition was selected.
- [x] Fade dialogs and backdrops on entry and exit, and respect reduced-motion preferences for these and artwork transitions.
- [x] Preserve accessible announcements, focus behavior, and responsive presentation; update directly conflicting artwork guidance in project documentation.
- [x] Add focused tests for delayed, changed, and failed artwork, grouped collection cards, navigation continuity, and reduced motion.

## Answer

Implemented on `ticket/05-06`: artwork responses are cached as decoded blob
URLs so grouped Album cards and Album navigation share the same displayed
image without selecting an Edition. Replacements load off-screen, crossfade
only when ready, and clear to a missing-art or retry state after failure.
Dialogs and backdrops fade on entry and exit and stop animating for reduced
motion. Updated the conflicting artwork guidance in
[the roadmap](../../../roadmap.md). Focused browser coverage is in
[artwork-transition-browser.test.ts](../../../../tests/artwork-transition-browser.app.test.ts);
the main implementation is
[album-artwork.tsx](../../../../src/app/album-artwork.tsx).
