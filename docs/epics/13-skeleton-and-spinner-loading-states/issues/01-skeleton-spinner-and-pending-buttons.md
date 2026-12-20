# 01: Skeleton and Spinner components, and pending buttons

**Type:** implementation

**What to build:** Shared Skeleton and Spinner components exist, and the Button component has a pending state that shows the Spinner before its label, disables the button and keeps its width. Every button that saves selections, creates or edits Edition corrections, changes a Release's Edition, retries, refreshes, loads more or clears cached searches uses it, instead of swapping its label or silently disabling. Animations stop under `prefers-reduced-motion`, and the conventions say when to use a skeleton and when a spinner.

**Blocked by:** None (can start immediately). Epic 12 must be resolved first.

**Status:** ready-for-agent

- [ ] Skeleton: a block in the surface's muted colour with a subtle pulse, sized by its caller. Spinner: sized to sit in a button next to its label, with an accessible name when not inside a labelled button.
- [ ] Animations live in the global styles and are off under `prefers-reduced-motion`.
- [ ] Button pending state shows the Spinner, disables the button and keeps its width and label.
- [ ] Convert every listed action that still exists after epics 08 and 11.
- [ ] Conventions: data loads whose final layout is known use a skeleton of that layout; actions use an inline spinner on the control that started them; text-only loading messages are not the visible loading state.
- [ ] Browser tests: a saving button shows a spinner, keeps its label and is disabled until done; with reduced motion emulated, skeletons and spinners do not animate.
- [ ] Demo-mode screenshots at desktop and mobile widths recorded in the Answer.
