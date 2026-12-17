# 04: Refine collection browsing, Album details, and artwork caching

Status: resolved

## Problem

Album and Edition actions are visually heavy, Release tabs do not look like
segmented controls, and Edition artwork can be cropped. Library cards mix
Format details into the grid without providing a way to filter by Format.
Some artwork is requested directly from the artwork provider rather than
through Discfolio, and browser caching is disabled.

Collectors need a clearer artwork-led interface and consistent, locally cached
artwork without losing existing collection workflows or offline access.

## Design direction

Use the [Aurral Album detail](../../docs/related-software/aurral/aurral-album-detail.png),
[Album menu](../../docs/related-software/aurral/aurral-album-menu.png), and
[Albums grid](../../docs/related-software/aurral/aurral-albums.png) as visual
inspiration, not as a request to reproduce Aurral's player or navigation.
Retain Discfolio's identity and warm, dark palette.

On Album details, use a responsive hero with the cover on the left and Album
title, Artist, year, and collection actions alongside it. Use a subtle
theme-based gradient rather than extracting colors from artwork. Stack the hero
on narrow screens. Keep Editions and Releases below it. Library and Wishlist
cards should use a quieter, borderless artwork-and-text treatment.

## Collection actions and navigation

- Replace Library and Wishlist plus/check combinations with borderless,
  circular icon buttons: an outlined/filled collection or record icon for
  Library and an outlined/filled heart for Wishlist. The filled variant
  indicates membership. Use transparent backgrounds at rest and subtle
  circular hover, focus, and press feedback.
- Apply these actions at both Album and Edition scopes. Preserve existing
  behavior: an inactive action opens the add workflow; an active action
  requests removal with the existing confirmation and appropriate scope.
  Library and Wishlist membership remain independent.
- In the Album hero, use icon-only actions with accessible names and tooltips
  available on hover and focus instead of persistent membership text.
- Make Album and Edition ellipsis buttons circular and borderless. Open an
  accessible anchored popover menu with compact list rows for the existing
  management options; preserve keyboard operation, dismissal, and focus
  restoration.
- Replace Album-detail breadcrumb-like links with one left-arrow Back control.
  Return to the previous in-app page, preserving Artist context and relevant
  navigation state. For a direct entry with no previous in-app page, fall back
  to Search; do not send users to an unrelated external history entry.

## Segmented tabs

- Use the existing Base UI Tabs primitive, styled as a segmented control, for
  the Release Format tab groups, including the collection selection dialog,
  and the Album/Artist Search switch where it functions as a tab group.
  Preserve current selection and loading behavior.
- Keep keyboard navigation and meaningful tab and panel relationships. On
  narrow screens, allow the segments to scroll horizontally rather than
  wrapping; the selected segment must remain visible and reachable.

## Library Format filter

- Add a single-select Format dropdown above the Library grid. Default to All
  formats, and keep the selection in the URL so Back navigation restores it.
  Include available owned Formats and an Unknown option when applicable.
- Filter by owned Copies, not known released Formats or Wishlist preferences.
  An Album matches if at least one of its Copies matches; show only matching
  Edition names while a filter is active. An Edition with both a CD Copy and a
  Copy of unknown Format matches both CD and Unknown.
- Remove Format text from Library cards, but retain Edition names. Leave
  Wishlist Format details visible and do not add a Wishlist Format filter.
- If an existing filter URL has no matches, show a distinct no-matches state
  with an action returning to All formats. Navigation counts continue to
  count all distinct Albums in each list, independent of the Library filter.
- Extend the validated Library response if needed to distinguish unknown
  Copies from Editions that also have known Formats.

## Artwork proxy and cache

- Route all externally sourced artwork displayed by the application through
  the backend, including unsaved Search results, Library, Wishlist, Album and
  Edition views, and Release artwork. Do not expose a generic arbitrary-URL
  proxy; retain input validation and upstream image safety limits.
- Cache successfully retrieved artwork persistently and on demand. A local
  copy survives restarts and removal of the final Library or Wishlist entry;
  caching an unsaved Album must not add it to either collection. Do not
  proactively download the catalog or apply time-based eviction.
- Preserve existing cached artwork when upgrading. Schema changes must use
  append-only migrations, support existing databases, and work with the
  documented persistent deployment configuration.
- Send a one-week browser cache policy for successful artwork responses.
  Successful explicit refreshes must cause the new artwork to be displayed
  immediately despite cached browser responses, including after navigation
  or reload. Do not cache error responses as successful artwork.
- Retain the last successfully cached artwork if an upstream refresh fails,
  and report the failure. Keep the existing saved-Album refresh workflow;
  unsaved artwork remains cached until the Album is saved and refreshed.
- Preserve release-to-Album artwork fallback where applicable. Show a
  missing-artwork placeholder for confirmed missing images and an explicit,
  retryable error for service or storage failures. Cached images must remain
  usable when the upstream artwork service is unavailable.
- Show complete Edition artwork within a consistent frame without horizontal
  cropping. Fix equivalent visible cropping where encountered; do not mandate
  a blanket change to every artwork presentation.
- Update any removal warning that incorrectly implies that artwork is deleted,
  while preserving accurate warnings about collection data.

## Preservation and accessibility

Preserve existing collection and Edition semantics, exact Release selection,
editing dialogs, unsaved-change protection, removal confirmations, catalog
discovery, metadata refresh, errors, and offline behavior. The same Album or
Edition may be in both Library and Wishlist. Keep controls accessible by
keyboard and screen reader, with visible focus, meaningful names and status
messages, sufficient contrast, and reduced-motion support. Avoid horizontal
page overflow at 320px, 768px, and 1280px widths and at 200% zoom.

## Verification

- Exercise Album- and Edition-scoped add, edit, and confirmed removal in both
  lists, including an Album present in both. Test icon names and states,
  popover keyboard navigation and dismissal, and focus restoration.
- Test Back from Search, Library, Wishlist, and Artist, including filtered
  Library state and a direct Album link. Test segmented controls with keyboard
  navigation and narrow-screen overflow.
- Test All, each available Format, Unknown, mixed known/unknown Copies,
  multiple Editions, a no-matches URL, and unchanged navigation counts.
  Verify Wishlist cards retain their desired Format details.
- Test first fetch, persistent cache hits after restart and collection
  removal, unsaved Albums, exact Release fallback, missing artwork, offline
  cache hits, storage/upstream failures, safe input validation, and upgrade
  from an existing database with cached artwork.
- Verify successful responses' one-week browser caching and immediate
  freshness after successful refresh, including a reload. Verify failed
  refresh retains the prior image and errors are not cached as artwork.
- Inspect complete non-square Edition artwork, populated and empty views,
  and the hero and menus at phone, tablet, desktop, and 200% zoom. Check
  reduced motion, contrast, keyboard access, and a screen-reader spot check.
- Run the repository's relevant focused tests, lint, formatting, type-check,
  and production build checks; use isolated data and controlled services.

## Scope and relationship to prior work

This spec extends [the previous UI refinement](../02-ui-refinement/spec.md). Its
Library Format filter, removal of Format text from Library cards, artwork proxy,
and persistent caching intentionally supersede that spec's corresponding
out-of-scope and unchanged-persistence assumptions. It does not add a music
player, tracklists, accounts, pricing, new Formats, new collection semantics,
or a general application navigation redesign.
