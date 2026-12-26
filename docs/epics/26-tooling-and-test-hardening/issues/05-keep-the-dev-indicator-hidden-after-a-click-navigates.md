# 05: Keep the dev indicator hidden after a click navigates

**Type:** implementation

**What to build:** The fix for [16/16](../../16-retro-findings-checks-and-design-rounds/issues/16-keep-the-dev-indicator-hidden-after-a-click-navigates.md). `scripts/shot.mjs` adds the style that hides the Next.js dev indicator once, after `page.goto`, so a `--click` that loads a new document shows it again. Add the style with `page.addInitScript` so every document in the shot browser gets it.

**Blocked by:** 02

**Status:** ready-for-agent

- [ ] A shot whose click navigates to another page shows no dev indicator.
