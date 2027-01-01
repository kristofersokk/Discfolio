# Conventions: UI

Read before UI or design work, and read [Code](code.md) too when the UI is
built. The hard rules for every session are in [Always](always.md); the other
parts are listed in the [conventions index](../conventions.md).

## Responsive design

- Design and check UI changes at phone, tablet, and desktop widths. Keep
  navigation, content, and controls usable as the layout adapts.
- Use purposeful animations or transitions for most visible UI changes,
  including artwork changes and dialogs. Respect reduced-motion preferences
  and avoid delaying or obscuring content and interaction.
- Place links to external services in a three-dot menu rather than displaying
  them as standalone links. Keep ordinary in-app navigation accessible.

## User flows and visual clarity

- Start UI work from the user's goal and the path to complete it. Keep the
  page's purpose, important information, and primary action easy to identify;
  group related content and use descriptive headings, labels, and action text.
- Remove repeated or unnecessary steps, but do not optimize for click count
  alone. Evaluate task completion, time, errors, user understanding, and
  accessibility; preserve meaningful choices, context, and recovery.
- Use progressive disclosure for genuinely secondary information, not to hide
  content most users need. Keep controls recognizable and their outcomes clear.
- Every new view must be reachable from the synthetic-data demo at `/demo`.
  Add representative fixtures and a link from that page when introducing a
  view or a materially different view state. Start the isolated demo with
  `npm run demo`.
- Choose every visual design change with the user in rounds, before the
  change is built for real:
    1. Start the [design ticket](planner.md#specs-and-tickets) by listing in
       it, from the code, every place where the changed part appears, each
       width at which its layout differs, its sizes, and the longest text it
       can hold. Then prototype two candidates in demo mode as throwaway
       code, using demo data, or hard-coded mock data where the real data does not exist yet.
       Skip tests, checks and code review while prototyping. Prototypes reuse
       shared components, such as `FormatSelector`, `ReleaseArtwork` and the
       Release row pieces, in their existing look; changing a shared
       component's look is a design question of its own, shown to the user
       as a candidate. Prototype small
       visual variants, such as an icon, colour or spacing, by injecting
       them into the running demo page (for example a style or DOM change
       made through Playwright) instead of editing source.
    2. Show each candidate as real screenshots, cropped to the part of the UI
       that changed, with nothing drawn over it, because outlines block the
       view; a short label says what changed (`npm run shot`; see
       [Demo mode](../development.md#demo-mode); use a named recipe from
       `scripts/shot-recipes/` with `--recipe <name>` where one fits, and
       add a recipe when a view will be shot again; show a loading state with
       `--hold`, an error with `--fail` or `--answer`, and a tooltip with
       `--hover`). Put them on one sheet with `npm run sheet`, one row per
       change and one column each for today and the candidates: at desktop
       width first, and at mobile width too once a direction is chosen.
       Before the final choice, the sheets have shown every entry of the list
       from step 1, or say why it looks the same as another.
       Never use text or ASCII mockups. Let the user choose one and give
       feedback, revise the prototype, and show it again. Finish only when the
       user likes the design and has no further suggestions.
    3. Then build the chosen design properly: with the real data, accessible,
       covered by tests, passing every check and reviewed. Delete the
       prototypes.
    4. Review the built design as the next rule describes, so that changes
       from real data or accessibility work are confirmed, and record the
       final choice in the issue.
- Review every UI change in demo mode before its issue is resolved, whether
  or not it went through a design round: start `npm run demo`, check the
  change at desktop (1280 px wide) and mobile (390 px wide) widths, and attach
  screenshots at both widths to the issue's Answer, taken with
  `npm run shot` (cropped to the changed part, not outlined so that the view
  stays clear, with a short label that says what changed, as in step 2).
- The agent never picks a design on the user's behalf; when the work runs in
  subagents, the orchestrating agent shows the candidates and relays the
  feedback. The agent that takes the screenshots checks them; the
  orchestrating agent views only the ones it presents. Its other rules for
  design rounds are in [Design rounds](coordinator.md#design-rounds).
- See the research on [modern UI, accessibility, and UX](../research/modern-web-ui-style-trends-accessibility-and-ux-re.md),
  [decluttering](../research/ui-decluttering-guidance.md), and
  [task flows, visual clarity, and action priority](../research/task-flows-visual-clarity-and-action-prioritization.md).

## Theme and components

- Use the semantic color utilities defined in `src/app/theme.css`, such as
  `bg-background`, `bg-surface`, `text-foreground`,
  `text-muted-foreground`, `text-tertiary`, and `border-border`.
- When creating or reworking UI, first consider existing shared components and
  the available Base UI components. Prefer an appropriate, use-case-specific
  component over composing simpler UI parts when it fits the interaction.
- Add UI components with `npx shadcn@latest add <component>`. Generated source
  lives in `src/components/atoms` and is maintained in this repository; review
  generated source and theme changes before accepting them.
- Use the shared class-merging helper in `src/lib/utils.ts`.
- Share components for visual consistency and testability, not only for less
  code. Shared components follow atomic levels: atoms, molecules, organisms
  and templates; pages stay Next.js routes. Decide what to share by meaning,
  using judgement in reviews:
    - One concept is one component: never duplicate its markup, even within
      one view.
    - Atoms, primitives such as buttons, inputs, chips and the image
      placeholder, are always shared.
    - A molecule or organism stays next to its view until it is used three
      times, or twice across views; then it becomes shared.
    - Templates and the app frame, such as the sidebar, are shared by nature.
    - Things that only look alike but mean different things stay separate.
- Shared components live in `src/components/atoms`, `molecules`, `organisms`
  and `templates`; shadcn generates into `atoms`. Import them with the `@/`
  alias. Nothing else moves up front: a component moves in when it becomes
  shared.
- Show shared components in a dev-only gallery page rather than Storybook.
  Revisit Storybook when there are more than about 30 shared components or
  when visual regression tests are wanted.
- A button always has an outline or a background that differs from what
  surrounds it, unless its variant is meant to have neither, such as `link` or
  `ghost`. On the page or a borderless surface use the `outline` variant;
  inside an outlined box, such as a card, dialog, empty state or toast, use
  `filled`, as a second outline would be nested.
- Never nest thin borders: a bordered item must not sit inside a bordered
  container, such as an outlined card inside an outlined panel. Chips, badges,
  form fields, checkboxes and switches are small inline elements and are
  exempt. Covers have no frame; a missing one has the page colour, so that it
  still shows as a square. Separate each level by one means only, for example
  dividers between plain rows in one container, borderless surfaces, or
  outlined cards with no outer box. `tests/nested-outlines-browser.app.test.ts`
  checks the main views.
- Show subsections as groups. When a form, dialog or panel has a subsection,
  such as a choice with its options or a text field with its label and hint,
  keep the group's elements close together and leave clearly more space
  between groups and around the title, description and actions. Give the
  group label a subsection-heading style and mark the group up as a
  `fieldset` with a `legend`, or as a labelled group. If spacing alone does not
  set it apart, use a subtle tinted background, never a border. A control that
  belongs to one option, such as a name field for "New…", sits under or inside
  that option.
- A format filter over Releases, such as the album page's Releases list and
  the Library dialog's exact Release picker, uses the shared
  `FormatSelector`'s segmented look, the Releases list's selector. The Library
  and Wishlist page filters keep the pills look.
- Show loading with the shared `Skeleton` and `Spinner` components. A data
  load whose final layout is known shows a Skeleton of that layout. An action
  shows a Spinner on the control that started it: give a `Button` `pending`,
  which shows the Spinner before the unchanged label, ignores presses and
  keeps the button's width and focus. Text-only loading messages, such as
  "Loading..." or a label swapped for "Saving…", are not the visible loading
  state; keep that text only as a visually hidden status, set `aria-busy` on a loading region, and
  let the error and retry message replace a failed load's Skeleton.
- Every text button that starts an asynchronous action, such as saving,
  adding, removing, creating, deleting, searching or refreshing, is a `Button`
  with `pending` by default. A pending `Button` also ignores a second press
  made before it renders as pending, so the action runs once. Exceptions:
  buttons that only open or close a dialog or menu, navigation, instant local
  changes, menu items, which close their menu (a running album refresh still
  shows the Spinner in its disabled item), and a Retry that brings its
  loading region back.
- The `font-sans` utility uses Inter, from the files in
  [`src/app/fonts`](../../src/app/fonts/README.md), so that building and running
  need no internet. Add a font the same way, not with `next/font/google`.

## Image analysis

- Perform image analysis locally, without sending images to external analysis
  services. Downloading source images is permitted.

## Accessibility

- Aim for WCAG 2.2 AA in new and changed UI. Use semantic HTML, logical heading
  order, descriptive links and buttons, and labels for form controls. Provide
  useful alternative text for informative images and empty alt text for
  decorative images.
- Make functionality usable with a keyboard, with a visible focus indicator and
  a logical focus order. Do not rely on color alone to convey information.
  Associate validation errors with their fields and make status changes
  available to assistive technology where appropriate.
- For UI changes, check keyboard operation and focus, inspect at narrow
  viewports and 200% zoom, and measure relevant color contrast: at least 4.5:1
  for normal text, 3:1 for large text, and 3:1 for necessary non-text UI
  indicators. Spot-check changed interactive flows with a screen reader.
- No dedicated automated accessibility check is configured yet. An automated
  scan can supplement these checks, but does not replace manual testing.
- Use concise, dismissible success toasts for operation confirmation. Keep
  failures visible beside the affected content or fields, expose them as
  accessible alerts, and retain a clear retry or recovery action; a toast must
  not be the only way to discover or recover from an error.
- Ask for confirmation with the shared `ConfirmationDialog` and its
  `useConfirmation` hook, never with the browser's `alert`, `confirm` or
  `prompt`, which the lint rule `no-alert` refuses. Its list names what is
  removed or discarded, its note says what really happens to the rest, and its
  button names the action, such as "Remove 2 Copies".
- Give dialogs visible labels and field-associated validation, consistent
  action spacing, keyboard access, and predictable focus entry and restoration.
  Style scrollbars with clear contrast while preserving native scrolling.
