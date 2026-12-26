# 16: Keep the dev indicator hidden after a click navigates

**Type:** implementation

**What to build:** Found in the epic 16 review: `scripts/shot.mjs` adds the style that hides the Next.js dev indicator once, after `page.goto`. A `--click` that loads a new document drops it, so the indicator shows again in the crop. Add the style with `page.addInitScript` (or again after each click) so every document in the shot browser gets it.

**Blocked by:** None

**Status:** resolved

- [ ] A shot whose click navigates to another page shows no dev indicator.

## Comments

- 2026-12-26: Decided in the follow-up triage; replaced by [26/05](../../26-tooling-and-test-hardening/issues/05-keep-the-dev-indicator-hidden-after-a-click-navigates.md). Resolved at triage.
