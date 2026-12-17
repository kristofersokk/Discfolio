# 06: Preserve artwork through navigation and motion

**Type:** implementation

**What to build:** Keep artwork changes calm and accurate as collectors navigate, without showing a prior image as though it were the requested replacement.

**Blocked by:** None (can start immediately).

**Status:** ready-for-agent

- [ ] Keep the currently displayed image until its replacement is ready, then crossfade; after a definitive failure show the correct placeholder or retry state.
- [ ] Carry artwork displayed on a collection card into Album navigation without silently choosing an Edition or implying that another Edition was selected.
- [ ] Fade dialogs and backdrops on entry and exit, and respect reduced-motion preferences for these and artwork transitions.
- [ ] Preserve accessible announcements, focus behavior, and responsive presentation; update directly conflicting artwork guidance in project documentation.
- [ ] Add focused tests for delayed, changed, and failed artwork, grouped collection cards, navigation continuity, and reduced motion.
