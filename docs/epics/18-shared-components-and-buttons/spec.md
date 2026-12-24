# 18: Shared components and buttons

Status: ready-for-agent

## Problem Statement

Buttons are built three ways: 11 places use the shared Button, 17 use a raw button element and 31 elements, many of them links, get a button CSS class. The same Library and Wishlist actions look different on one Album page: icon-only buttons in the hero and on Edition cards, text pills on desktop Release rows and a small green icon on phone Release rows, with owned shown in yellow in one place and green in another. Disabled buttons look like faded primary buttons. Shared components sit loosely in the app folder with no structure, so it is hard to see what exists before building something new.

## Solution

Shared components move into atomic folders (atoms, molecules, organisms, templates). A design round picks one style for the Library and Wishlist actions and their states, and the final button variants and sizes. The shared Button grows to cover every case (link rendering, icons on either side, icon only, a link variant, one clear disabled style), every button in the app moves to it, and lint stops raw buttons from coming back. A dev-only gallery page shows every shared component in all its variants and states.

## User Stories

1. As the user, I want Library and Wishlist actions to look the same wherever they appear, so that I recognise them at a glance.
2. As the user, I want one colour for owned, so that the Library state means the same everywhere.
3. As the user, I want disabled buttons to look clearly disabled, so that I do not press a button that cannot act.
4. As the user, I want buttons of the same kind to look the same on every page, so that the app feels consistent.
5. As a developer, I want one Button that renders as a button or as a link with the same look, so that I never style links as buttons by hand.
6. As a developer, I want Button to take a leading icon, a trailing icon or an icon only, so that icon layouts are consistent.
7. As a developer, I want icon-only buttons to require an accessible name in their types, so that the build fails without one.
8. As a developer, I want a link variant that looks like inline text, so that actions inside sentences, such as retrying artwork, use Button too.
9. As a developer, I want Button to keep its pending spinner and double-press guard, so that asynchronous actions keep working as they do.
10. As a developer, I want lint to fail on a raw button element or a button class outside the shared components, so that new code cannot drift back.
11. As a developer, I want shared components in atomic folders, so that I can find what exists before writing new markup.
12. As a developer, I want shadcn to add generated components into the atoms folder, so that new primitives land in the right place.
13. As a developer, I want a gallery page showing every shared component in all variants and states, so that I can check consistency in one place.
14. As a designer, I want the gallery capturable by the screenshot tool, so that design rounds and reviews can include it.
15. As the user, I want the gallery unavailable in production builds, so that it never ships as a page.
16. As a developer, I want menu items, segmented tabs, format chips and checkboxes to keep their own components while sharing colour and size tokens with Button, so that each control keeps its interaction.

## Implementation Decisions

- Shared components live in atoms, molecules, organisms and templates folders under the components folder; shadcn's target moves from the ui folder to atoms. The folder layout is added to the conventions, which already hold the sharing rule.
- Existing components move into the folders when a ticket touches them; there is no big up-front move beyond the shadcn ui components.
- The design round (two variants, throwaway prototypes, cropped screenshots, as the conventions' visual design rule says) covers the Library and Wishlist actions in every place they appear (Album hero, Edition cards, Release rows on desktop and phone, collection dialog) and the resulting Button variants and sizes, including the disabled style.
- Button extends today's component: it keeps pending and the press guard; it renders a Next link when given a link target; it takes leading, trailing or only icons; icon-only use requires an accessible name in its props type; it has a link variant; its variants and sizes are the ones the design round picks.
- The Library and Wishlist actions become one shared molecule with the chosen states, used in every place they appear.
- Lint fails on a raw button element or a button class outside the shared components folders.
- The gallery is a route available in dev and demo mode that returns not found in production builds, and lists each shared component's variants and states.

## Testing Decisions

- Behaviour is tested at the highest seam: browser tests find buttons and actions by role and accessible name, never by class.
- Button's rendering choices (button or link, icon-only names, pending) are tested as a component through its public props. Prior art: the existing pending Button tests.
- The gallery is checked by a browser test that it renders in demo mode and is not found in a production build.
- The lint rule is tested against fixture files that should and should not fail.

## Out of Scope

- Menu items, segmented tabs, format chips and checkboxes becoming Button.
- Moving every existing component into the atomic folders (later epics move the ones they touch).
- Storybook (revisit per the conventions).

## Further Notes

Decided in the grilling session on 2026-12-25 after a demo walkthrough of every view. Findings F1 and F2; decisions D4 and D13 to D17, D27, D29 and D30. The sharing rule and the Storybook note are already in the conventions.
