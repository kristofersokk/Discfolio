# 01: Skeleton and Spinner components, and pending buttons

**Type:** implementation

**What to build:** Shared Skeleton and Spinner components exist, and the Button component has a pending state that shows the Spinner before its label, disables the button and keeps its width. Every button that saves selections, creates or edits Edition corrections, changes a Release's Edition, retries, refreshes, loads more or clears cached searches uses it, instead of swapping its label or silently disabling. Animations stop under `prefers-reduced-motion`, and the conventions say when to use a skeleton and when a spinner.

**Blocked by:** None (can start immediately). Epic 12 must be resolved first.

**Status:** resolved

- [x] Skeleton: a block in the surface's muted colour with a subtle pulse, sized by its caller. Spinner: sized to sit in a button next to its label, with an accessible name when not inside a labelled button.
- [x] Animations live in the global styles and are off under `prefers-reduced-motion`.
- [x] Button pending state shows the Spinner, disables the button and keeps its width and label.
- [x] Convert every listed action that still exists after epics 08 and 11.
- [x] Conventions: data loads whose final layout is known use a skeleton of that layout; actions use an inline spinner on the control that started them; text-only loading messages are not the visible loading state.
- [x] Browser tests: a saving button shows a spinner, keeps its label and is disabled until done; with reduced motion emulated, skeletons and spinners do not animate.
- [x] Demo-mode screenshots at desktop and mobile widths recorded in the Answer.

## Answer

**Design round.** Three throwaway looks were prototyped in demo mode and shown
as outlined desktop and mobile crops of the pending Save selections button and
of Library skeleton cards, next to "before" crops of the "Saving…" label swap
and the "Loading Library..." text (`C:\Users\krist\AppData\Local\Temp\claude\s\148578196531\scratchpad\13-01\13-01-r1-*.png`):

- a: a ring spinner, and Skeleton blocks with an opacity pulse;
- b: three bouncing, fading dots, and a light shimmer sweep;
- c: three equalizer bars, and a brand-tinted pulse rippling across cards.

The user chose b's Spinner (three dots) and a's Skeleton (opacity pulse). The
prototype was reverted.

**Built.**

- `src/components/ui/spinner.tsx`: three dots in the current text colour,
  hidden from assistive technology unless given a `label`.
- `src/components/ui/skeleton.tsx`: a block in the surface's muted colour with
  the pulse, sized by its caller and `aria-hidden`.
- `src/components/ui/button.tsx`: `pending` shows the Spinner before the
  unchanged label and disables the button. The Spinner's space is kept while
  idle, with the label shifted to stay centred, so the width never changes. A
  new `size='inherit'` keeps the font size and wrapping of buttons styled by
  the global `.button` classes.
- The animations are in `src/app/globals.css` and stop under
  `prefers-reduced-motion: reduce`.
- Converted: Save selections; the Edition correction dialogs' submit buttons
  (Move Release, Make Edition and move, Save name); Refresh artist and album
  results; Load more artists and albums; Refresh discography; Clear cached
  searches. Their old "Saving…", "Moving…" and "Clearing…" texts are now
  visually hidden status messages. While "Refresh album metadata" or "Refresh
  releases" runs, its disabled menu item shows the Spinner by its label.
- Retry buttons are not converted. Each one disappears when clicked, because
  its region goes back to its loading state (the Skeletons of 02–04). The
  conventions now say that such a Retry needs no Spinner.
- Conventions: a rule in "Theme and components" covers when to use a Skeleton
  and when a Spinner, that loading text is never the visible state, and
  `aria-busy`.
- Tests: `tests/browser.test.ts` holds a Library save. While it is held, the
  test checks that the Save button shows the Spinner, keeps its label and width
  and is disabled. It also checks that the Spinner and a rendered `Skeleton`
  animate, and stop animating when reduced motion is emulated. No page uses
  the Skeleton yet (02–04 add those), so the test inserts the component's own
  markup.

**Final screenshots** (demo mode, the save held by the browser, outlined):
`C:\Users\krist\AppData\Local\Temp\claude\s\148578196531\scratchpad\13-01\13-01-final-idle-button-desktop.png`,
`C:\Users\krist\AppData\Local\Temp\claude\s\148578196531\scratchpad\13-01\13-01-final-pending-button-desktop.png`,
`C:\Users\krist\AppData\Local\Temp\claude\s\148578196531\scratchpad\13-01\13-01-final-idle-button-mobile.png` and
`C:\Users\krist\AppData\Local\Temp\claude\s\148578196531\scratchpad\13-01\13-01-final-pending-button-mobile.png`. The button is 172 px wide both
idle and pending. 01 uses the Skeleton on no page, so there is no Skeleton
crop; 02 shows it first.
