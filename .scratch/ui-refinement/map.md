# UI refinement implementation map

## Decisions-so-far

- The [spec](./spec.md) defines the scope and preserves existing collection,
  catalog, and offline behavior.
- Ticket 01 should selectively reuse the stash named `UI research and shadcn
  integration before spec` without overwriting existing work.
- Ticket 01 established the Base UI/shadcn component and theme foundation;
  see its [resolution](./issues/01-integrate-shadcn-ui.md#answer).
- Ticket 02 established the responsive application shell;
  see its [resolution](./issues/02-refine-application-shell.md#answer).
- Ticket 03 added distinct-Album navigation counts and mutation revalidation;
  see its [resolution](./issues/03-live-navigation-counts.md#answer).
- Ticket 04 refined the collection grids and empty states; see its
  [resolution](./issues/04-refine-collection-browsing.md#answer).
- Ticket 05 refined Search and Artist browsing; see its
  [resolution](./issues/05-refine-search-and-artist-browsing.md#answer).
- Ticket 06 refined Album identity and collection editing; see its
  [resolution](./issues/06-focus-album-collection-editing.md#answer).
- Ticket 07 moved named Edition collection editing into focused dialogs while
  preserving independent collection and Format behavior; see its
  [resolution](./issues/07-focus-named-edition-workflows.md#answer).
- Ticket 08 made released-Format evidence inspectable and editable in an
  accessible, unsaved-change-protected dialog; see its
  [resolution](./issues/08-focus-released-format-evidence.md#answer).
- Ticket 09 put catalog Releases behind an accessible disclosure while
  preserving discovery and maintenance workflows; see its
  [resolution](./issues/09-expandable-catalog-releases.md#answer).
- Ticket 10 added restrained, reduced-motion-aware animation to dynamic lists;
  see its [resolution](./issues/10-animate-dynamic-lists.md#answer).
- Ticket 11 records the outstanding manual screen-reader Album dialog check.
- Each ticket's own status and blockers are authoritative. Start with the
  first unblocked, unclaimed ticket in issue order.
- Ticket 06's remaining screen-reader check is recorded in
  [ticket 11](./issues/11-screen-reader-album-dialogs.md).

## Issue order

| Ticket                                                                                           | Blocked by     | Status       |
| ------------------------------------------------------------------------------------------------ | -------------- | ------------ |
| [01: Integrate shadcn/ui with Base UI](./issues/01-integrate-shadcn-ui.md)                       | None           | resolved     |
| [02: Refine the application shell](./issues/02-refine-application-shell.md)                      | 01             | resolved     |
| [03: Show live Library and Wishlist counts](./issues/03-live-navigation-counts.md)               | 02             | resolved     |
| [04: Refine Library and Wishlist browsing](./issues/04-refine-collection-browsing.md)            | 01             | resolved     |
| [05: Refine Search and Artist browsing](./issues/05-refine-search-and-artist-browsing.md)        | 01             | resolved     |
| [06: Focus Album identity and collection editing](./issues/06-focus-album-collection-editing.md) | 01             | resolved     |
| [07: Focus named Edition workflows](./issues/07-focus-named-edition-workflows.md)                | 06             | resolved     |
| [08: Focus released-Format evidence editing](./issues/08-focus-released-format-evidence.md)      | 06             | resolved     |
| [09: Make catalog Releases expandable](./issues/09-expandable-catalog-releases.md)               | 06             | resolved     |
| [10: Animate dynamic lists accessibly](./issues/10-animate-dynamic-lists.md)                     | 04, 05, 07, 09 | resolved     |
| [11: Screen-reader spot-check Album editing](./issues/11-screen-reader-album-dialogs.md)         | 06             | needs-triage |
| [11: Screen-reader spot-check Album editing](./issues/11-screen-reader-album-dialogs.md)         | None           | needs-triage |
