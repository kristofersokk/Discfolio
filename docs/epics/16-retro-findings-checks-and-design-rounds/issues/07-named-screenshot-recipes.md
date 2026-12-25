# 07: Named screenshot recipes

**Type:** implementation

**What to build:** `npm run shot -- --recipe <name>` loads the URL, clicks, selectors, outline and height from a committed recipe file, with command-line flags overriding it. Add a `collection-dialog` recipe (album with several Editions, Album actions, Manage Library, two exact Release pickers open).

**Blocked by:** None

**Status:** resolved

- [x] Recipes load and flags override them; recipe loading is tested.
- [x] The design-round rule points to recipes.

## Answer

- `scripts/shot.mjs` gains `--recipe <name>` (and `--height <px>`); `loadRecipe` reads `scripts/shot-recipes/<name>.json` and flags on the command line replace its values. Tested in `tests/shot-args.test.ts` (a temporary recipe folder, plus the committed `collection-dialog` recipe).
- `collection-dialog` opens the demo album "Full Circle" (three Editions), Album actions, Manage Library, switches on the first two Editions and opens their exact Release pickers. The Editions must be switched on for the pickers to exist. The outline is CSS only because it runs in the page, not through Playwright.
- The design-round rule (conventions, "User flows and visual clarity", step 2) and `docs/development.md` point to recipes.
- Review fixes: `docs/development.md` now says only clicks and `wait` take Playwright selectors; `selectors` and `outline` are CSS. Follow-ups: [16](./16-keep-the-dev-indicator-hidden-after-a-click-navigates.md) (dev indicator after a navigating click) and [17](./17-validate-recipe-values-like-flags.md) (recipe value validation).
