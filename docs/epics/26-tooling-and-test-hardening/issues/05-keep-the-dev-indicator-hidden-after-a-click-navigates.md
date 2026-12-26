# 05: Keep the dev indicator hidden after a click navigates

**Type:** implementation

**What to build:** The fix for [16/16](../../16-retro-findings-checks-and-design-rounds/issues/16-keep-the-dev-indicator-hidden-after-a-click-navigates.md). `scripts/shot.mjs` adds the style that hides the Next.js dev indicator once, after `page.goto`, so a `--click` that loads a new document shows it again. Add the style with `page.addInitScript` so every document in the shot browser gets it.

**Blocked by:** 02

**Status:** resolved

- [x] A shot whose click navigates to another page shows no dev indicator.

## Answer

`shot` hides the dev indicator with `page.addInitScript`, which runs in every page the shot browser loads. The script adds a constructed style sheet to `document.adoptedStyleSheets` instead of a `<style>` element, because it can run before the page has an element to put one in.

In a real demo, the indicator's `display` was `none` on `/demo` and still `none` after a full page load of `/gallery`. That was a one-off Playwright script with the same init script, not a `shot` run.

Test seen failing first: `a shot hides the dev indicator, also after a click loads another page` in `tests/shot-dev-indicator-browser.app.test.ts`. It crops a square together with an `nextjs-portal` element, so a visible indicator makes the picture larger. The shot without a click passed, and the one with a click was 366 by 366 pixels instead of 116 by 116.
