# 02: Build the grouped collection dialog

**Type:** implementation

**What to build:** The collection dialog in the design chosen in 01, at desktop and phone widths.

**Blocked by:** 01

**Status:** resolved

- [x] Each Edition's choices sit in a group named for the Edition.
- [x] The phone layout stays inside the dialog without sideways scrolling.
- [x] Browser tests select by role and accessible name.
- [x] Demo-mode screenshots at desktop and phone widths in the Answer.

## Answer

Built the a1y10 design in `edition-selections.tsx` and `globals.css`:

- Each Edition is a `fieldset` named by its `legend`, so its switch, owned
  formats and exact Release picker sit in a group named for the Edition. The
  Edition switch is a native checkbox with `role="switch"`, labelled by the
  Edition name.
- The dialog description, the Digital note, the per-Edition hint and the
  catalog format line are screen-reader only.
- Release rows reuse `ReleaseArtwork`, `ReleaseDisambiguation` and
  `ReleaseDetailChips` (new `hideUnknown` option, so no dashed Unknown chips),
  with dates from `releaseDateLabels()` over each Edition's Releases. The
  checkbox's accessible name is the title, formats, note and details line.
  Release titles are `h3`; covers load only while a picker is open.
- The picker keeps the shared `FormatSelector` segmented look, unrestyled
  (only trimmed to the block's width).
- `docs/conventions.md` gains the rule that a format filter over Releases uses
  the segmented look. `scripts/shot.mjs` gains `SHOT_HEIGHT` and moves the
  pointer away before the crop (documented in `docs/development.md`).

Tests: `tests/exact-release-browser.test.ts` checks each Edition's group has
its own switch, CD checkbox and format tabs, that the switch toggles, and
that at 390 px the page and dialog do not scroll sideways (the format filter
was already covered there). Release names in it and in
`tests/release-row-actions-browser.test.ts` follow the new accessible names.
`npm run check` passes (7 checks).

Screenshots: [desktop](../screenshots/15-02-built-1280.png),
[phone 390 px](../screenshots/15-02-built-390.png).

One difference from the a1y10 target: the whole Release row is no longer a
click target for its checkbox (the checkbox at the right edge is), because a
label cannot hold the cover's Retry button or the block text correctly.
