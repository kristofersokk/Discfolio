# 06: Make comparison sheets with one command

**Type:** implementation

**What to build:** `npm run sheet` puts screenshots on one labelled sheet for a design round, and `npm run shot` can hold a request to show a loading state. See the [spec](../spec.md).

**Blocked by:** 03

**Status:** resolved

- [x] The command takes rows of labelled pictures, such as Today, A and B, and writes one PNG. Pictures keep their size, and each label stands above its picture.
- [x] It adds no dependency: Playwright, which `shot` uses, can render the sheet.
- [x] A missing picture fails with its path, and nothing is written.
- [x] `npm run shot` has an option that holds the requests matching a URL pattern while the picture is taken, also in a recipe. The Answer has a picture of the Library's loading state.
- [x] [Demo mode](../../../development.md#demo-mode) describes both, and the rounds in [UI](../../../conventions/ui.md#user-flows-and-visual-clarity) ask for the sheet.

## Answer

- `npm run sheet -- <sheet.json> <out.png>` (`scripts/sheet.mjs`) renders a
  title, column headings and named rows with Playwright. A cell is a picture, a
  labelled picture or stack of pictures, or empty. The input and a missing
  picture are checked before the browser starts, so a failure writes nothing.
- `npm run shot -- --hold <url-pattern>` (recipe key `holds`) leaves matching
  requests unanswered, fails when a pattern matched none, and waits for the
  other requests instead of network idle. It no longer waits for animations that
  never end after a `--click`.
- The Library's loading state, made with `--hold "**/api/library"` and put on
  one sheet with `npm run sheet`:

    ![The Library's loading state at 1280 and 390 wide](../screenshots/38-06/library-loading.png)

Tests seen failing first: `tests/shot-args.test.ts` (recipe `holds` missing),
`tests/shot-browser.app.test.ts` (`Unknown option --hold`) and
`tests/sheet.app.test.ts` (`scripts/sheet.mjs` not found).
