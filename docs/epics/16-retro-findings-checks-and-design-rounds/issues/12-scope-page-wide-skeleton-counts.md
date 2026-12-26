# 12: Scope page-wide skeleton counts in browser tests

**Type:** implementation

**What to build:** Found in [04](./04-fix-the-flaky-releases-loading-test.md): its flake came from a "no skeletons left" check that also counted cover skeletons, which load on their own timing. `tests/browser.test.ts` (~850 and ~1197) counts every `[data-slot="skeleton"]` on the page or in `main` after an error. Any cover or artwork that shows its own skeleton there would make those checks timing-dependent. Scope them to the loading region they test, or hold the artwork responses, as 04 did.

**Blocked by:** None

**Status:** resolved

- [ ] No browser test asserts zero skeletons over a scope where artwork loads on its own timing.

## Comments

- 2026-12-26: Decided in the follow-up triage; replaced by [26/01](../../26-tooling-and-test-hardening/issues/01-scope-page-wide-skeleton-counts.md). Resolved at triage.
