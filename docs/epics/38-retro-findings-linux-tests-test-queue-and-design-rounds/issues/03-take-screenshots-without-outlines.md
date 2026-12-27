# 03: Take screenshots without outlines

**Type:** implementation

**What to build:** `npm run shot` outlines nothing unless `--outline` is given, and the conventions ask for plain screenshots with a short label that says what changed. See the [spec](../spec.md).

**Blocked by:** None

**Status:** resolved

- [x] Without `--outline`, on the command line or in a recipe, the picture shows the page as it is. The recipes in `scripts/shot-recipes/` outline nothing.
- [x] Both places in [UI](../../../conventions/ui.md#user-flows-and-visual-clarity) that ask for outlined changes ask for plain pictures and a label instead, and say why in a few words.
- [x] [Demo mode](../../../development.md#demo-mode) describes the new default.

## Answer

`npm run shot` outlines only when `--outline` (or a recipe's `outline` key) is
given; the two recipes no longer have the key. Both places in UI that asked for
outlines ask for plain pictures and a short label, and Demo mode describes the
new default. No other convention or skill asked for outlined screenshots.

Seen failing first:

- `parses repeated selectors, widths and outlines nothing by default`
  (`tests/shot-args.test.ts`): `outline` was `'.a, .b'`, not `undefined`.
- `the committed recipes outline nothing` (same file): `collection-dialog` had
  `'[role=dialog] summary'`.
- `a shot outlines nothing unless --outline is given`
  (`tests/shot-browser.app.test.ts`, renamed from
  `shot-dev-indicator-browser.app.test.ts`): the plain picture had 621 red
  pixels, not 0.
