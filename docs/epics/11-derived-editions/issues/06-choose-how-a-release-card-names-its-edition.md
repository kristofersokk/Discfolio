# 06: Choose how a Release card names its Edition

**Type:** follow-up

Found while building [01](./01-derive-editions-from-tracklists.md), which
removed the per-Release Edition select from Release cards. So that a card
still says which Edition a Release belongs to, 01 shows a plain muted line,
"Edition: Standard edition", in the card's existing `muted` text style. That
line is a stopgap that nobody chose as a visual design.

**Blocked by:** None.

**Status:** resolved

- [x] Choose how a Release card shows its derived Edition (a line, a badge,
      a chip beside the Release details, or nothing), together with the
      move-a-Release control that ticket
      [03](./03-correct-derived-editions.md) adds.

## Answer

The user chose candidate A from the three that ticket
[02](./02-name-and-order-derived-editions.md) built: a Release card names its
Edition as the first chip of its details row, in the brand colour, with a
dashed outline for the Unknown edition (`ReleaseEditionChip` in
`src/app/albums/[id]/edition-labels.tsx`). It replaces the stopgap
"Edition: Standard edition" line. Where the
move-a-Release control goes is left to ticket
[03](./03-correct-derived-editions.md).
