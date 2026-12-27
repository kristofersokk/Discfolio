# 23: UI follow-ups

Status: resolved

## Problem Statement

Five UI follow-ups from earlier epics were left out of the visual consistency pass. Thin-bordered items still sit inside thin-bordered containers (a frame within a frame) in places such as the outlined Edition cards inside the Album page's sections and panels and dialogs with outlined content. On phones, the "⋯" Release actions menu of a Release card whose title wraps drops onto its own line below the title. The grouped Releases list no longer shows which Releases the collector moved to their Edition, since the "· moved" marker went with the Edition chip. On phones a Release row offers each collection action twice, as row buttons and as ⋯ menu items. Search and the discography paste the same utility override on a Button to let long titles wrap, outside the shared component.

## Solution

Find every remaining nested thin border and remove the pattern place by place through design rounds. Keep the Release actions menu at the top right beside a wrapping title on phones. Show a small marker on Release rows the collector moved, chosen in a design round. Decide in a design round whether the phone menu keeps its collection items. Give Button an approved way to wrap long text and remove the pasted overrides.

## User Stories

1. As the user, I want no thin-bordered item inside a thin-bordered container anywhere in the app, so that the pages look calm and consistent.
2. As a phone user, I want the Release actions menu beside the Release title even when the title wraps, so that the card reads as one heading with its actions.
3. As the user, I want to see which Releases I moved to an Edition by hand, so that I can tell my corrections from the derived grouping.
4. As a screen-reader user, I want the moved marker to have accessible text such as "moved here by you", so that the information is not visual only.
5. As a phone user, I want each collection action offered once on a Release row, or twice only if that is the chosen design, so that the row is not cluttered.
6. As a developer, I want Button to wrap long text through its own option, so that no page pastes its own override.

## Implementation Decisions

- 01 lists every remaining nested thin border with a cropped screenshot at desktop and phone widths, then removes them through prototype design rounds; places that need more work become their own tickets in this epic.
- 02 is a visual design change chosen with the user; the cause is `.release-card-heading` in `src/app/globals.css`.
- 03 is chosen in a design round (one idea: a small "Moved" tag beside the Release title) and then built.
- 04 is chosen in a design round from a sheet of Today, keeping the menu items, and dropping them, then built.
- 05 is chosen in a design round and added to Button and the component gallery; the pasted `h-auto min-h-9 max-w-full min-w-0 whitespace-normal py-2` overrides in `src/app/search/search.tsx` and `src/app/artists/[id]/discography.tsx` go.
- Components a ticket touches move into the atomic folders per the conventions' sharing rule, and design rounds use shared components.

The user chose these designs from sheets on 2026-12-27:

- 01: Covers lose their frames everywhere. Outlined buttons inside an outlined box become filled ones. The format tabs in the collection dialog get a tinted track without an outline. Cards and panels keep their outline. A missing cover gets a darker background, the page colour, so that it still shows as a square; a loading cover keeps the lighter Skeleton. "On Wishlist" is solid gold with dark text, in Release rows too. A filled button is grey: 20% of the text colour over the card colour, 28% on hover; its disabled state may stay faded, and while pending it has yellow text and a yellow Spinner without a yellow outline. The user's rule for buttons, to be added to the UI conventions: a button always has an outline or a background that differs from what surrounds it, unless its variant is meant to have neither, such as a link.
- 02 and 04: On phones a Release row has no Library and Wishlist icon buttons. The "..." menu keeps its collection items and stays at the top right, level with the title's first line. Wider screens keep their row buttons.
- 03: A moved Release shows an arrow and "Moved here by you" on a line of its own under the date.
- 05: A Button that wraps its text is centred, with tighter lines, more padding and balanced line lengths.
- Release rows no longer show "MusicBrainz format: ..." lines, for any format and at every width. The value stays stored and in the Release's metadata dialog, as "Original format descriptions". Chosen in the epic's review; screenshots at [1280](./screenshots/23-review/01-release-rows-1280.png) and [390](./screenshots/23-review/01-release-rows-390.png), where both Releases of "GIMME SOME TRUTH." had such lines.

## Testing Decisions

- Screenshots at 1280 and 390 wide are attached to each ticket's Answer.
- 02 gets a browser test of bounding boxes: the menu's top is level with the title's first line at 390 wide.
- 03 gets a browser test that finds the marker by its accessible name on a moved Release and not on others. Prior art: the existing Releases list browser tests.

## Out of Scope

- New features on any page.
- Other visual changes found while doing these; record them as `needs-triage` follow-ups.

## Further Notes

Decided in the follow-up triage grilling on 2026-12-25. Replaces follow-ups 12/05, 10/11 and 12/06 with tickets 01, 02 and 03; the follow-ups were resolved at triage on 2026-12-26. Tickets 04 and 05 were added in the follow-up triage on 2026-12-26 and replace 18/13 and 18/14, which were resolved at triage.
