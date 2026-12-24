# 21: Collapsible sidebar

Status: ready-for-agent

## Problem Statement

The sidebar always takes its full width on desktop and tablet, its look has not been designed alongside the rest of the app, and on phones it is a plain top bar. There is no way to give the content more room.

## Solution

A design round picks a new look for the sidebar, its collapsed form and the phone navigation. From tablet width up the sidebar collapses to an icon strip, with names in tooltips and the Library and Wishlist counts as badges. A toggle button in its header and Ctrl+B switch it, and the choice is remembered in a cookie so the first frame already shows the right state. Phones get their own navigation in the chosen design.

## User Stories

1. As the user, I want to collapse the sidebar, so that the content gets more room.
2. As the user, I want the collapsed sidebar to keep its icons, so that I can still navigate with one click.
3. As the user, I want names in tooltips on the collapsed icons, so that I know where each leads.
4. As the user, I want the Library and Wishlist counts to stay visible as badges when collapsed, so that I still see my collection size.
5. As the user, I want a toggle button in the sidebar header, so that collapsing is easy to find.
6. As a keyboard user, I want Ctrl+B to toggle the sidebar, so that I can switch it without the mouse.
7. As the user, I want the sidebar to remember whether it is collapsed, so that it stays as I left it across pages and visits.
8. As the user, I want the page to load with the sidebar already in its remembered state, so that it does not flash open and closed.
9. As the user, I want a redesigned sidebar that matches the app's look, so that the frame feels part of the app.
10. As a phone user, I want navigation designed for phones, so that it fits the small screen.
11. As a screen reader user, I want the toggle to announce its expanded state, so that I know whether the sidebar is collapsed.
12. As the user, I want the active page clearly marked in both forms, so that I know where I am.

## Implementation Decisions

- A two-variant design round (throwaway prototypes, cropped screenshots, as the conventions' visual design rule says) picks the expanded and collapsed sidebar and the phone navigation together.
- The collapsed state is stored in a cookie read on the server, so the server renders the remembered state; changing it updates the cookie without a reload.
- Collapsing applies from tablet width up; phones use their own navigation from the design round.
- The toggle is a shared Button in the sidebar header with an accessible name and its expanded state; Ctrl+B toggles it unless focus is in a text field.
- The sidebar is the app frame, so it is a shared organism or template under the conventions' sharing rule.

## Testing Decisions

- Browser tests at the page seam: toggling by button and by Ctrl+B, the state surviving navigation and reload, the server rendering the collapsed state from the cookie, tooltips and badges in the collapsed form, and the phone navigation. Prior art: the existing navigation browser tests.

## Out of Scope

- New navigation destinations.
- Changes to what the counts count.

## Further Notes

Decided in the grilling session on 2026-12-25 after a demo walkthrough of every view. Finding U3; decisions D9 to D12.
