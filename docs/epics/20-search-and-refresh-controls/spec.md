# 20: Search and refresh controls

Status: ready-for-agent

## Problem Statement

Search has three cache controls at once: "Clear cached searches", styled as a primary button with the same weight as Search, and a "Refresh … results" button in each of the Artist and Album sections. It reads as both a reset and a refresh. The Artist page puts "Refresh discography" as an outlined button in its filter row, while the Album page keeps its refresh actions in the "..." menu.

## Solution

Search has no cache controls: submitting a query always fetches fresh results, and a quiet status line says when the shown results were saved. The Artist page moves its refresh into the "..." menu, as on the Album page.

## User Stories

1. As the user, I want one Search button and no cache buttons, so that the search form is simple.
2. As the user, I want submitting a query again to fetch fresh results, so that I can refresh without a separate button.
3. As the user, I want to see when the shown results were saved, so that I know how fresh they are.
4. As the user, I want stale saved results to keep refreshing on their own, so that I rarely need to search again.
5. As the user, I want the Artist page's refresh in its "..." menu, so that refresh lives in the same place as on the Album page.
6. As the user, I want the Artist page filter row to hold only filtering and sorting, so that it reads as one group.
7. As a developer, I want no endpoint or code left for clearing cached searches once nothing uses it, so that dead code does not linger.

## Implementation Decisions

- Search removes "Clear cached searches" and both per-section refresh buttons; submitting the form always asks for fresh results, even for an unchanged query; stale results keep refreshing in the background as today.
- The status line shows when the results were saved, such as "Saved results from 10 minutes ago", in muted text.
- The clear-cache endpoint and its client code are removed if nothing else uses them.
- The Artist page's "Refresh discography" becomes an item in its "..." menu, with the same progress and error feedback as the Album page's refresh items.

## Testing Decisions

- Browser tests at the page seam: submitting an unchanged query requests fresh results; no cache buttons exist; the saved line shows; the Artist menu item refreshes the discography. Prior art: the existing search and Artist browser tests.

## Out of Scope

- Changing how search results are cached on the server.
- Album page refresh actions.

## Further Notes

Decided in the grilling session on 2026-12-25 after a demo walkthrough of every view. Findings U1, U2, F3 and F4; decisions D2 and D3. The disabled Search button's look is fixed by epic 18's disabled style.
