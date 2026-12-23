# 01: Prototype grouped collection dialog variants

**Type:** design

**What to build:** Two throwaway prototypes of the collection dialog in which each Edition, its owned formats and its exact Release picker read as one nested group. Show desktop crops first, then phone once the user picks a direction; iterate until the user approves.

**Blocked by:** None

**Status:** resolved

- [x] Prototypes and screenshots follow the conventions' visual design rule.
- [x] No nested thin borders (chips, badges and form fields are exempt).
- [x] The chosen design and its screenshots are recorded in the Answer.

## Answer

Chosen after twelve rounds (throwaway prototype on `proto/15-01`, variant
`a1y10`), from the user's feedback:

- **Edition:** each Edition is a borderless tinted card. Its header has the
  Edition name and a switch at the right end, instead of a checkbox.
- **Formats:** the owned formats are plain checkboxes in a row under the
  header, with no chip outline or pill.
- **Exact Releases:** "Choose exact Releases" opens one slightly darker inset
  block, with no further level inside it.
    - **Format filter:** the Releases list's segmented format selector,
      unrestyled, spanning the block and scrolling sideways when it overflows.
    - **Release rows:** like the album page's Release rows, simplified: a square
      cover on the left (4rem on desktop, a fixed 3rem on phones), the title, a
      muted "Already saved" style status line, the status · country · date line
      (dates from `releaseDateLabels()`: the year, or month and year when Releases
      in the Edition share a year), then the detail chips from the left edge
      with a small gap above them. Dashed "Unknown" chips are left out. A larger
      brand-accent checkbox sits at the right edge, level with the title.
- **Less text:** "Select Editions and save your choices.", the Digital note,
  the per-Edition hint and the catalog format line under the Edition name are
  hidden visually and kept for screen readers. Headings are in sentence case.
- **Not chosen:** the numbered-rail variant (B), a whole-row selectable
  Release with a check mark, and the pills format filter.

Screenshots: [before](../screenshots/15-01-round1-current-1280.png),
[desktop](../screenshots/15-01-round12-a1y10-1280.png),
[phone 390 px](../screenshots/15-01-round12-a1y10-390.png),
[phone 360 px](../screenshots/15-01-round12-a1y10-360.png).
