# 13: Skeleton and spinner loading states

Status: ready-for-agent

## Problem Statement

While data loads, most of the app shows plain text such as "Loading
Library...", "Loading album...", "Loading releases..." or "Searching
MusicBrainz for X...". The layout then jumps when the content arrives. Buttons
that start an action either just become disabled with no sign of progress, or
swap their label for text such as "Saving..." that changes their width. There
are no skeleton or spinner components and no loading animation in the app.

## Solution

Add a Skeleton and a Spinner component and use them consistently. Data loads
whose final layout is known show a skeleton of that layout. Button actions
show an inline spinner and keep their label. Artwork keeps its fade-in on top
of a skeleton box. Screen readers still hear what is loading, and animation
stops for people who prefer reduced motion. The rule goes into the
conventions.

## User Stories

1. As a collector, I want the Library and Wishlist to show skeleton cards while loading, so that the page doesn't jump when items arrive.
2. As a collector, I want the album page to show a skeleton hero while the Album loads, so that I can see the page is coming.
3. As a collector, I want the Releases list to show skeleton Edition groups and rows while loading, so that the list keeps its shape.
4. As a collector, I want the Editions area and collection buttons on the album page to show skeletons while membership loads, so that I don't click a button that isn't ready.
5. As a collector, I want the Release picker in the collection dialog to show skeleton rows while loading, so that the dialog keeps its size.
6. As a collector, I want artwork to show a skeleton box of the final size and then fade in, so that covers don't pop in.
7. As a collector, I want an Artist's discography to show skeleton cards while it loads, with the loaded count still announced, so that I can see progress.
8. As a collector, I want saved-status badges on the discography to show a small skeleton while checking, so that the cards don't change size afterwards.
9. As a collector, I want the navigation counts to show a skeleton pill while loading, so that the navigation doesn't shift.
10. As a collector, I want search results to show skeleton rows while searching, so that I know the search is running.
11. As a collector, I want refresh and load-more to show skeleton rows below the existing results, so that I keep what I already see.
12. As a collector, I want buttons that save, create, clear, refresh, retry or load more to show a spinner and keep their label while working, so that I can see the action is running without the button changing size.
13. As a collector, I want a button to be disabled while its action runs, so that I can't start it twice.
14. As a screen-reader user, I want loading regions marked busy and their status announced, so that I know what is loading and when it finishes.
15. As a collector who prefers reduced motion, I want skeletons and spinners not to animate, so that the app respects my setting.
16. As a collector, I want error states to replace skeletons with the existing error and retry messages, so that a failure never looks like endless loading.
17. As a maintainer, I want one Skeleton and one Spinner component, so that loading states look the same everywhere.
18. As a maintainer, I want the conventions to say when to use a skeleton and when a spinner, so that new UI follows the same rule.

## Implementation Decisions

- Add a Skeleton component (a block in the surface's muted colour with a
  subtle pulse, sized by its caller) and a Spinner component (sized to sit
  inside a button next to its label) to the shared UI components. Their
  animations live in the global styles and are turned off under
  `prefers-reduced-motion`.
- The Button component gains a pending state that shows the Spinner before the
  label, disables the button and keeps its width.
- Rule, recorded in the conventions: data loads whose final layout is known
  use a skeleton of that layout, and actions use an inline spinner on the
  control that started them. Text-only loading messages are not used as the
  visible loading state.
- Skeletons replace the visible loading text in these places: the Library and
  Wishlist grid, the album hero, the Releases list (in the layout chosen in
  spec 12), the Editions and membership area, the collection dialog's Release
  picker, the discography grid and its saved-status badges, the navigation
  counts, and search results, including skeleton rows below existing results
  during refresh and load-more.
- Artwork: the existing "Loading artwork" and "Loading exact cover" text is
  replaced by a Skeleton of the artwork's final size. The fade-in is kept.
- Spinners replace label swaps and silent disabling for these actions: saving
  selections, creating and editing Editions or their corrections, changing a
  Release's Edition, retry, refresh, load-more and clearing cached searches.
- Accessibility: each loading region sets `aria-busy` and keeps a visually
  hidden status message, such as the existing "Loaded X of Y" discography
  progress, so screen readers announce loading and completion. Spinners have
  an accessible name or sit inside a button whose label stays.
- Data fetching stays where it is today, in client components. Moving it to
  Server Components with Suspense or `loading.tsx` is out of scope.

## Testing Decisions

- Good tests slow down or hold the fake catalog or API response and check what
  the page shows and announces while waiting and after, not CSS classes.
- Prior art: the existing Playwright browser tests and the browser-test
  server, which can delay responses.
- Cover these cases:
    - the Library grid, album page and Releases list show skeletons and
      `aria-busy` while a response is held, and real content afterwards with no
      visible loading text;
    - a saving button shows a spinner, keeps its label and is disabled until
      done;
    - with reduced motion emulated, skeletons do not animate;
    - a failed load replaces skeletons with the error and retry message.
- Visual review screenshots in demo mode, at desktop and mobile widths, per
  the UI review convention from spec 12.

## Out of Scope

- Moving data fetching to Server Components, Suspense or route-level
  `loading.tsx`.
- Changing what data is fetched or when.
- Progress bars or time estimates.

## Further Notes

Depends on spec 12, so the redesigned Releases list gets its skeleton once.
Several loading states listed in the inventory belong to Discogs or manual
Edition creation, which specs 08 and 11 remove. Only the loading states left
after those specs are converted.
