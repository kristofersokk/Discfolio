# 02: Refine the Discfolio experience

Status: ready-for-agent

## Problem Statement

Discfolio's interface feels sparse in some places and cluttered in others.
Navigation is plain, collection cards do not make efficient use of smaller
screens, and Album details expose several editing workflows and long Release
lists at once. The result feels like an early prototype rather than a modern,
distinctive music collection app. Library and Wishlist do not show their size
in navigation, and changes to lists happen abruptly.

Collectors need a clearer, more welcoming interface without losing existing
ways to search, manage Editions and Formats, browse Releases, or use saved
information offline.

## Solution

Give Discfolio a cohesive, artwork-led visual identity and a more compact,
responsive layout. Keep the Album and its collection status prominent, while
revealing editing forms and detailed catalog information when needed. Add a
simple original brand mark, recognizable navigation icons, accessible counts,
and restrained interaction and list motion.

Use shadcn/ui as the styled component foundation and AutoAnimate for suitable
dynamic lists and grids. Preserve the existing dark, warm palette as a starting
point, and adapt it into a more refined record-collection aesthetic.

## User Stories

1. As a collector, I want Discfolio to look like a considered music product, so that browsing my collection feels enjoyable.
2. As a collector, I want a recognizable Discfolio mark and wordmark, so that the app has a distinct identity.
3. As a collector, I want Album artwork to be prominent, so that I can recognize music visually.
4. As a collector, I want clear differences between headings, metadata, actions, and supporting text, so that I can scan a page quickly.
5. As a collector, I want the existing warm, dark visual character refined, so that the interface feels cohesive rather than generic.
6. As a collector, I want compact layouts without unnecessary blank space, so that useful information is visible without excessive scrolling.
7. As a collector, I want breathing room around important content, so that a denser layout does not become crowded.
8. As a collector, I want navigation items to have recognizable icons and labels, so that I can find Library, Wishlist, and Search quickly.
9. As a collector, I want the current navigation item to be obvious, so that I know where I am.
10. As a collector, I want Library's navigation count to reflect its displayed Albums, so that I can see the size of my collection.
11. As a collector, I want Wishlist's navigation count to reflect its displayed Albums, so that I can see the size of my Wishlist.
12. As a collector with multiple Editions of an Album, I want the count to match the Album cards I see, so that the count is predictable.
13. As a collector with an Album in both lists, I want it counted independently in each list, so that each count reflects its own contents.
14. As a collector, I want counts to update after successful changes, so that navigation does not become stale.
15. As a collector, I want a failed or still-loading count distinguished from zero, so that I am not misled about my collection.
16. As a mobile collector, I want navigation and counts to remain discoverable and usable, so that I can move between views without a desktop sidebar.
17. As a mobile collector, I want cards sized for the screen rather than one oversized cover at a time where space allows, so that I can browse efficiently.
18. As a collector with a small or empty collection, I want a purposeful empty state and a clear way to search, so that the screen is useful without artificial filler.
19. As a collector, I want Library and Wishlist cards to show relevant Album, Artist, Edition, and Format information, so that I can identify entries without opening each one.
20. As a collector, I want the Album detail view to emphasize the cover, title, Artist, year, and collection status, so that I understand the Album at a glance.
21. As a collector, I want clear actions for adding or editing Library and Wishlist entries, so that I can manage them without navigating a wall of forms.
22. As a collector, I want Format editing presented in a focused dialog or equivalent contained workflow, so that details appear when I need them.
23. As a collector, I want to create and edit named Editions in focused workflows, so that infrequent actions do not dominate the Album view.
24. As a collector, I want released-Format evidence available when needed, so that I can maintain it without confusing it with ownership or desire.
25. As a collector, I want catalog Releases grouped behind a clear expandable section, so that a long list does not overwhelm Album details.
26. As a collector, I want incomplete catalog results and discovery progress to remain clear, so that I do not mistake missing results for nonexistent Releases.
27. As a collector, I want existing Release-to-Edition assignments and correction controls preserved, so that I can maintain my catalog data.
28. As a collector, I want manual metadata refresh to remain available, so that I can update source data without losing personal corrections.
29. As a collector, I want the distinction between owned, desired, and known released Formats preserved, so that each selection keeps its existing meaning.
30. As a collector, I want to retain the option to remove a Wishlist entry when adding the same Edition to Library, so that ownership does not silently change my wishes.
31. As a collector, I want an empty Wishlist Format selection to continue meaning any Format, so that I can express flexible interest.
32. As a collector, I want meaningful errors, retry actions, and save progress to remain visible, so that failures are not mistaken for success.
33. As a collector, I want unsaved edits protected when dismissing a dialog, so that I do not accidentally lose work.
34. As a collector, I want destructive removal warnings preserved, including the warning about final saved Album data, so that I can make an informed choice.
35. As a collector searching for music, I want clear search controls and scannable Album and Artist results, so that I can locate a result quickly.
36. As a collector, I want adding, removing, or reordering visible items to transition smoothly, so that I can follow changes in context.
37. As a collector, I want hover and focus feedback that feels responsive but subtle, so that controls feel interactive without distracting from artwork.
38. As a collector who prefers reduced motion, I want movement minimized, so that the interface remains comfortable.
39. As a keyboard user, I want every action and dialog operable without a mouse, so that I can complete the same workflows.
40. As a screen-reader user, I want meaningful names, status messages, and count descriptions, so that the interface does not depend on icons or color alone.
41. As a collector using zoom or a small screen, I want content and controls to remain readable and reachable, so that I can use the app without horizontal scrolling.
42. As a collector without a catalog connection, I want saved Albums and Editions to remain browsable and editable, so that the redesign does not weaken offline use.
43. As a maintainer, I want reusable theme tokens and components, so that future changes remain consistent.
44. As a maintainer, I want the styling and motion choices verified against real interactions, so that visual polish does not hide functional regressions.

## Implementation Decisions

- Treat this as a visual and interaction refinement of existing workflows, not
  a change to collection semantics, persistence, search behavior, or catalog
  data. Use the existing domain vocabulary: Album, Artist, Edition, Format,
  Release, Library, and Wishlist.
- Integrate shadcn/ui with Base UI primitives, using maintained local component
  source and the existing Tailwind setup. The prior integration is stashed,
  not part of the current working tree; reuse it if deliberately restored, or
  integrate afresh. Do not silently overwrite existing styles or user work.
- Map shadcn/ui semantic tokens to the app's warm dark palette. Keep brand
  emphasis separate from shadcn's accent and muted surface meanings, and
  preserve readable contrast and existing states while migrating components.
- Create an original, simple record-inspired mark and wordmark, not a copy of
  an existing logo. Use a consistent icon set with text labels; decorative
  icons must not duplicate accessible names. Keep the product artwork-led,
  avoiding heavy ornament, constant motion, or empty decorative panels.
- Refine the application shell, Library, Wishlist, Search, Artist browsing,
  and Album detail using consistent spacing, typography, controls, card
  treatments, active states, and mobile layouts. Preserve navigation targets,
  search semantics, loading/error/empty states, and Artist return context.
- Show a small count beside each Library and Wishlist navigation label,
  including in the mobile navigation. **Count distinct Album IDs represented
  in that list**, matching the grouped Album cards; multiple Editions of one
  Album count once. Counts are independent, zero is shown only after a
  successful empty response, and an unavailable count must not appear as
  zero. This is a specification assumption made because the existing lists
  group Editions into Album cards; revisit it if product terminology changes.
- Derive counts from existing local Library and Wishlist data and keep them
  synchronized after successful additions, edits, and removals, including
  changes on Album detail and named Edition workflows. Handle failures and
  revalidation explicitly; do not make catalog availability a dependency or
  introduce polling. Keep counts available and meaningful to assistive
  technology.
- Make Album artwork and identity the detail view's visual anchor. Show concise
  Library and Wishlist status and actions without displaying every editing
  form simultaneously. Use shadcn/ui dialogs or similarly contained accessible
  interactions for Format editing, named Edition editing, and evidence editing;
  retain clear nonmodal access to actions and visible save/error feedback.
- Use a collapsible section rather than a modal for potentially long catalog
  Release lists. Preserve incremental discovery, completeness/progress,
  associations, retries, and access to all existing results.
- Dialogs must have accessible names, initial focus, focus containment, Escape
  and close controls, and focus restoration to the trigger. Prevent accidental
  loss of unsaved changes; keep validation and server errors associated with
  the relevant controls. Destructive confirmations must retain existing data
  loss warnings and not silently alter Library or Wishlist entries.
- Add `@formkit/auto-animate` to suitable dynamic list/grid parents, including
  collection grids, search results, Artist discographies, and dynamic Edition
  or Release lists where items are actually added, removed, or reordered.
  Keep stable item identity and mounted containers where needed. Do not delay
  persistence, loading, errors, focus, or navigation for an animation. Use
  subtle CSS transitions for hover and focus; AutoAnimate does not replace
  them. Respect `prefers-reduced-motion` for both mechanisms.
- Keep interactions responsive at 320px phone, 768px tablet, and 1280px
  desktop widths and at 200% zoom, without unintended horizontal overflow.
  Normal text must have at least 4.5:1 contrast, large text and necessary
  non-text indicators at least 3:1. Hover-only actions are not acceptable.
- No schema migration or new collection semantics are needed. Reuse existing
  server boundaries and validated responses; add or adjust an API only if
  existing data cannot provide correct counts, preserving offline behavior.

## Testing Decisions

- Primary seam: the existing isolated browser workflow against a running
  application with a temporary database and controlled catalog/artwork
  services. Test observable user outcomes rather than component internals,
  CSS class names, or animation-library implementation details. This is the
  proposed seam for the entire feature; use existing API/store tests only
  where a count contract or persistence behavior actually changes.
- Cover Library and Wishlist counts for empty lists, distinct Albums with
  multiple Editions, the same Album in both lists, successful additions and
  removals, a failed mutation, and failed or loading count responses.
- Exercise the Album detail workflows through the UI: open, edit, save,
  cancel, validation and server failure, unsaved-change protection, keyboard
  operation, focus return, destructive warnings, Wishlist independence,
  released-Format evidence, and catalog discovery/association.
- Verify Search, Artist browsing, collection navigation, errors/retries, and
  saved-data offline workflows remain usable. Use representative Album art,
  missing art, long names, and an Album with several Releases and Editions.
- Check list updates and stable selection/focus without asserting animation
  implementation details. Check reduced-motion behavior and ensure
  functionality does not wait for motion to finish.
- Inspect representative populated, empty, loading, and error screens at phone,
  tablet, desktop, and 200% zoom; check overflow, keyboard focus, contrast, and
  a screen-reader spot check. Capture before/after screenshots for comparison.
- Run the repository's applicable lint, formatting, type-check, tests, and
  production build checks. Use isolated test data rather than a real
  collection or live MusicBrainz.

## Out of Scope

- Price discovery, new collection fields, new Formats, tracklists, accounts,
  and changes to the Album/Edition/Release model.
- New sorting or filtering features, unless required to preserve an existing
  interaction; the goal is refinement rather than feature expansion.
- Changing how owned Formats, Wishlist preferences, catalog evidence, offline
  persistence, or deletion are interpreted.
- A blanket rewrite of every control, mandatory modal use for long content, or
  decorative animation for its own sake.

## Further Notes

- [Component library research](../../docs/research/headless-component-libraries.md)
  and reference screenshots of [Album detail](../../docs/research/ui-album-desktop.png),
  [Album editing](../../docs/research/ui-album-editing-desktop.png),
  [desktop Wishlist](../../docs/research/ui-wishlist-desktop.png), and
  [mobile Wishlist](../../docs/research/ui-wishlist-mobile.png) accompany this
  spec. The screenshots show a real local Wishlist and Album.
- The prior shadcn setup remains in the stash named
  `UI research and shadcn integration before spec`, for a later ticket.
  The stash also contains copies of the research and screenshots now included
  with this spec; restoring the whole stash may conflict with those files.
- The previous live search for “cartoon motion” produced Album results, but a
  later screenshot attempt encountered MusicBrainz rate limiting. Browser
  verification should use the existing controlled catalog fixtures.
- AutoAnimate documentation: https://auto-animate.formkit.com/ . shadcn/ui
  documentation: https://ui.shadcn.com/docs .
