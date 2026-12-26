# 06: Phone bar labels are cut with large text on a narrow phone

**Type:** follow-up

**Found in:** the review of epic 21.

**Status:** needs-triage

## Problem

With 200% text on a 320 px wide phone, the bottom bar's labels are cut to
"Libr…", "Wis…" and "Sea…" (the truncated label in
`src/components/molecules/navigation-link.tsx`). The accessible names stay
whole, and nothing is cut at 360 px and wider.

## Suggestion

Cap the label size in the bar.
