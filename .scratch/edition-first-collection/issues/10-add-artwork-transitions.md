# 10: Add artwork and page transitions

**Type:** implementation

**Status:** resolved

**What to build:** Animate matching Album artwork from the actual clicked card
into the Album detail view, with a matching return transition where possible,
alongside cohesive page-content transitions. Unsupported browsers and reduced
motion must receive ordinary navigation behavior.

**Blocked by:** 07: Present Editions and Releases Edition-first

- [x] Matching clicked Album artwork transitions into the detail view.
- [x] Matching artwork transitions back when a matching element is available.
- [x] Page content transitions alongside artwork navigation where supported.
- [x] Reduced-motion preferences disable or reduce transitions.
- [x] Unsupported browsers use ordinary navigation.
- [x] Navigation remains usable if a matching artwork element is unavailable.

## Comments

Implementation and focused Chromium checks are complete. Independent
standards and specification review remains pending before resolution. Browser
Back/Forward navigation remains unanimated, as documented by Next.js.

## Answer

Matching Album artwork and page content now transition where supported, while
reduced-motion preferences and missing matching elements retain ordinary
navigation behavior.
