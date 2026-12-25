# 16: Keep the dev indicator hidden after a click navigates

**Type:** implementation

**What to build:** Found in the epic 16 review: `scripts/shot.mjs` adds the style that hides the Next.js dev indicator once, after `page.goto`. A `--click` that loads a new document drops it, so the indicator shows again in the crop. Add the style with `page.addInitScript` (or again after each click) so every document in the shot browser gets it.

**Blocked by:** None

**Status:** needs-triage

- [ ] A shot whose click navigates to another page shows no dev indicator.
