# 03: Take screenshots without outlines

**Type:** implementation

**What to build:** `npm run shot` outlines nothing unless `--outline` is given, and the conventions ask for plain screenshots with a short label that says what changed. See the [spec](../spec.md).

**Blocked by:** None

**Status:** ready-for-agent

- [ ] Without `--outline`, on the command line or in a recipe, the picture shows the page as it is. The recipes in `scripts/shot-recipes/` outline nothing.
- [ ] Both places in [UI](../../../conventions/ui.md#user-flows-and-visual-clarity) that ask for outlined changes ask for plain pictures and a label instead, and say why in a few words.
- [ ] [Demo mode](../../../development.md#demo-mode) describes the new default.
