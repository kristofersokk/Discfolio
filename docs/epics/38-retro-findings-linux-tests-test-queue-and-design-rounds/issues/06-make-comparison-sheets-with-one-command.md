# 06: Make comparison sheets with one command

**Type:** implementation

**What to build:** `npm run sheet` puts screenshots on one labelled sheet for a design round, and `npm run shot` can hold a request to show a loading state. See the [spec](../spec.md).

**Blocked by:** 03

**Status:** ready-for-agent

- [ ] The command takes rows of labelled pictures, such as Today, A and B, and writes one PNG. Pictures keep their size, and each label stands above its picture.
- [ ] It adds no dependency: Playwright, which `shot` uses, can render the sheet.
- [ ] A missing picture fails with its path, and nothing is written.
- [ ] `npm run shot` has an option that holds the requests matching a URL pattern while the picture is taken, also in a recipe. The Answer has a picture of the Library's loading state.
- [ ] [Demo mode](../../../development.md#demo-mode) describes both, and the rounds in [UI](../../../conventions/ui.md#user-flows-and-visual-clarity) ask for the sheet.
