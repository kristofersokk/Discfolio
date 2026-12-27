# 40: Interface and image follow-ups

Status: ready-for-agent

## Problem Statement

Epics 20, 22, 23, 27 and 32 left small flaws in the interface and in how images are loaded:

- Pressing Retry on the Artist page, a failed Artist image or a failed cover removes the button, and "Undo move" draws the Release again. Keyboard focus is then lost to the page.
- Small failed covers cut off their message and Retry button; at 48 pixels the button is almost hidden.
- The Album page's top panel breaks words at tablet width and overflows with large text. A long Release title pushes its row's buttons to the next line.
- An image whose bytes are broken is stored, so Retry gets the same bytes again.
- A failed image request stays open, so `npm run shot` times out.
- Some Commons credits carry archive notes, and freely usable images named `PDM-owner` are refused.

The claims were checked by reading the code and existing screenshots at triage, not by running the app.

## Solution

Move focus to what replaces a removed control, give small failed covers a Retry that fits, let the Album panel follow its own width, keep the row buttons beside the title, check image bytes when storing and reading, end failed requests, shorten credits that no licence requires, and accept `PDM-owner`.

## User Stories

1. As a keyboard or screen reader user, I want to keep my place after Retry or "Undo move", so that I need not start from the top.
2. As a user, I want a Retry that I can see and press on every cover size.
3. As a user with large text or a tablet, I want the Album page to fit without broken words or sideways scrolling.
4. As a user, I want a Release row's buttons in the same place whatever the title's length.
5. As a user, I want Retry to recover a broken image.
6. As a user, I want short image captions, and photos wherever a free one exists.
7. As an agent, I want `npm run shot` to work on a page with a failed image.

## Implementation Decisions

- 01, 02: The round starts from an icon-only Retry with an accessible name.
- 03: Focus moves to the area that replaces the button: the status line on the Artist page, as `src/app/search/search.tsx` does, and the image's own frame for Artist images and covers. The user left the choices on focus to the agent.
- 04: The undone move uses the same `refocusRelease` as the move dialog.
- 05: Both image components have the flaw.
- 06: The panel uses a container query, as [22/06](../22-visual-consistency-pass/issues/06-fit-the-browse-controls-at-any-width.md) did for the browse controls.
- 08: The first bytes are checked against the four accepted types when an image is stored and when a stored one is read, so images stored before are repaired too. A file that starts correctly but is cut off still passes; decoding every image was not wanted.
- 09: Only CC BY and CC BY-SA require the credit, so only CC0 and public domain credits are shortened.
- 10: Commons says of [PDM-owner](https://commons.wikimedia.org/wiki/Template:PDM-owner) that the copyright holder applied the Public Domain Mark, and that its community found that this declares the work public domain. That fits "public domain" in the [glossary](../../glossary.md).
- 04 to 07 have one sensible result each, so they need no design round.

## Testing Decisions

- 02 to 04, 06 and 07 are tested through browser tests that hold the app's API answers; layout is measured, as the existing test for phone Release rows does.
- 08 to 10 are tested through their modules' functions with controlled answers, as `tests/artwork.test.ts` and `tests/artist-image.test.ts` do.

## Out of Scope

- Phone bar labels with 200% text at 320 pixels ([21/06](../21-collapsible-sidebar/issues/06-phone-bar-labels-cut-with-large-text.md), won't fix).
- Cookies that Safari forgets ([21/05](../21-collapsible-sidebar/issues/05-safari-may-forget-the-sidebar-state.md), won't fix).

## Further Notes

Decided with the user in the follow-up triage on 2026-12-27. The tickets replace 20/05, 22/10, 23/06, 23/07, 23/08, 27/03, 27/04, 32/03, 32/04 and 32/05, which were resolved at triage. The user wants one design round for 01 and [39/01](../39-catalog-follow-ups/issues/01-choose-how-a-moved-release-shows-its-copy.md) together; neither epic waits for the other otherwise.
