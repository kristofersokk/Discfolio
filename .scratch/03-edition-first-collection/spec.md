# 03: Edition-first collection management

Status: ready-for-agent

## Problem Statement

Collectors must navigate several technical controls to understand an Album and
record what they own or want. Released-Format evidence can be mistaken for
ownership, long catalog Release lists make selection difficult, and Album
collection controls only describe the standard Edition. Sidebar counts visibly
reload during navigation, and moving between pages feels disconnected.

Collectors need to browse understandable Editions first, choose an exact
Release only when useful, and manage Library and Wishlist membership without
losing the ability to work with incomplete catalog data or offline.

## Solution

Make the Album view and collection pickers Edition-first, with artwork and
clear collection status. Put the standard Edition first, followed by named
Editions. Let collectors record an Edition and Format without selecting a
specific Release, or optionally identify the precise catalog Release.

Replace personal released-Format evidence with direct ownership and Wishlist
workflows. Discover catalog Releases on Album visits, cache them for 30 days,
and present them in chronological, Format-grouped tabs. Keep sidebar counts
stable across navigation and animate matching Album artwork between cards and
details, with accessible fallbacks.

This prototype change may reset the existing collection once through an
explicit operation. It must not reset data during normal startup or refresh.

## User Stories

1. As a collector, I want to see an Album's Editions at a glance, so that I can understand my choices without scanning a long Release list.
2. As a collector, I want the standard Edition listed first, so that the usual choice is easy to find.
3. As a collector, I want named Editions sorted alphabetically after the standard Edition, so that I can find them predictably.
4. As a collector, I want Edition artwork when available, so that I can recognize the version I own or want.
5. As a collector, I want Album artwork as a fallback, so that an Edition without its own artwork remains recognizable.
6. As a collector, I want confidently identified catalog Editions shown before I save them, so that I can discover available choices.
7. As a collector, I want catalog discovery to leave Library and Wishlist unchanged, so that browsing does not imply ownership or desire.
8. As a collector, I want uncertain Release classifications left unclassified, so that they are not falsely presented as the standard Edition.
9. As a collector, I want unclassified Releases accessible, so that I can still find and select them.
10. As a collector, I want to correct a Release's Edition association, so that catalog classification reflects my knowledge.
11. As a collector, I want my association corrections retained during catalog refresh, so that I do not have to repeat them.
12. As a collector, I want the standard Edition available while discovery runs, so that I can start without waiting for the catalog.
13. As a collector, I want to create a named Edition manually, so that an incomplete catalog does not prevent me recording it.
14. As a collector, I want loading and incomplete discovery clearly indicated, so that I do not mistake partial results for a complete catalog.
15. As a collector, I want the Library add workflow to start with Editions, so that I can choose a version without first identifying a pressing.
16. As a collector, I want the Wishlist add workflow to start with Editions, so that I can express what I want without a specific pressing.
17. As a collector, I want to select multiple Editions before saving, so that I can record related choices efficiently.
18. As a collector, I want selections saved explicitly, so that merely selecting a row does not change my collection.
19. As a collector, I want to choose one or more owned Formats for an Edition, so that my Library reflects my collection.
20. As a collector, I want each unspecified-release owned Format to represent a separate Copy, so that CD and vinyl ownership are distinct.
21. As a collector, I want to wish for specific Formats, so that I can describe my preferences.
22. As a collector, I want to wish for any Format of an Edition, so that I need not decide on a Format.
23. As a collector, I want to record ownership even if the catalog lacks Format information, so that catalog completeness does not control my collection.
24. As a collector, I want to select an exact Release optionally, so that I can identify the pressing I own or want.
25. As a collector, I want the Release drill-down to show Releases associated with the selected Edition, so that I can narrow down my choice.
26. As a collector, I want an unclassified Release selectable without guessing its Edition, so that uncertain catalog data does not block me.
27. As a collector, I want to select multiple specific Releases, so that I can record more than one pressing.
28. As a collector, I want a multi-Format Release treated as a whole, so that the selection represents the issuing I chose.
29. As a collector, I want to select an unknown-Format Release, so that I need not invent its Format.
30. As a collector, I want a specific Release selection to create only that selection, so that I do not accidentally get a duplicate unspecified entry.
31. As a collector, I want to add both a specific Release and an unspecified entry deliberately, so that the app can represent both when I intend them.
32. As a collector, I want ownership tracked as individual physical or digital Copies, so that the data can represent multiple copies later.
33. As a collector, I want the initial interface to assume one Copy per new selection, so that ordinary entry remains simple.
34. As a collector with multiple existing Copies, I want their presence disclosed, so that editing does not silently collapse them to one.
35. As a collector, I want Wishlist Releases represented as desires rather than owned Copies, so that wanting and owning remain distinct.
36. As a collector, I want the same Edition or Release in both lists, so that ownership does not prohibit further interest.
37. As a collector, I want an option to remove an existing wish when adding the matching Edition or Release to Library, so that I can decide whether the wish remains.
38. As a collector, I want Album-level Library and Wishlist icons to reflect any entry for the Album, so that I can see its overall status.
39. As a collector, I want each Edition card to show its own Library and Wishlist status, so that I can distinguish Editions.
40. As a collector, I want active and inactive icons to be distinguishable without color alone, so that status is clear and accessible.
41. As a collector, I want an inactive Album icon to open the corresponding add workflow, so that I can choose Editions or Releases.
42. As a collector, I want an active Album icon to remove entries only from the selected list, so that the other list is unaffected.
43. As a collector, I want an active Edition icon to remove only that Edition's entries from the selected list, so that other Editions remain intact.
44. As a collector, I want confirmation before removing multiple entries or Copies, so that I understand the scope of removal.
45. As a collector, I want a warning before removing the last collection entry deletes local collection data or artwork, so that I can make an informed decision.
46. As a collector, I want secondary Album and Edition actions in appropriately scoped three-dot menus, so that the main view stays concise.
47. As a collector, I want menu actions to edit individual Library or Wishlist selections, so that I do not need to remove an entire Album.
48. As a collector, I want hidden multiple Copies retained during ordinary editing, so that my data is not silently lost.
49. As a collector, I want a clear way to remove a Release and all of its Copies, so that removal has an understandable scope.
50. As a collector, I want Release discovery to begin when I visit an Album, so that the choices can be ready when needed.
51. As a collector, I want cached Releases shown immediately, so that I can browse without waiting for a network request.
52. As a collector, I want completed catalog results cached for 30 days, so that repeated visits do not cause unnecessary requests.
53. As a collector, I want a visible Release refresh icon, so that I can update the catalog before the cache expires.
54. As a collector, I want broader metadata refresh available separately, so that a Release-only refresh has a predictable scope.
55. As a collector, I want Releases loaded incrementally, so that large catalogs are usable before discovery completes.
56. As a collector, I want to retry failed discovery without losing already shown results, so that temporary failures do not interrupt my work.
57. As a collector, I want incomplete discovery identified and retryable rather than treated as fresh for 30 days, so that missing data is not hidden.
58. As a collector, I want my saved Copies and wishes retained if a refreshed catalog omits a Release, so that source changes cannot erase my collection.
59. As a collector, I want a saved Release's current catalog details and corrected classification shown without changing its ownership, so that metadata updates do not alter my intent.
60. As an offline collector, I want cached Releases and saved collection information available, so that I can continue browsing.
61. As an offline collector without cached Releases, I want to record an unspecified-release Edition and see a retryable discovery error, so that a catalog outage does not block me.
62. As a collector, I want ordinary catalog cache retained when I remove the last collection entry, so that browsing and collection membership remain separate.
63. As a collector, I want the catalog section called Releases, so that its purpose is understandable.
64. As a collector, I want an All tab and tabs for each supported Format, so that I can view the whole catalog or narrow it down.
65. As a collector, I want multi-Format Releases shown under each applicable Format, so that I can find them in either place.
66. As a collector, I want an Unknown tab for Releases without known Formats, so that incomplete catalog data remains visible.
67. As a collector, I want Releases ordered newest first, so that recent issuings are easiest to find.
68. As a collector, I want partially known dates considered and unknown dates last, so that ordering remains useful with incomplete metadata.
69. As a collector, I want tied dates ordered consistently, so that Release lists do not jump unpredictably.
70. As a collector, I want personal released-Format evidence removed from the interface, so that it cannot be confused with ownership.
71. As a collector, I want Release Formats retained as catalog attributes, so that Format tabs and Release selection still work.
72. As a collector, I want sidebar counts to count distinct Albums in each list, so that multiple Editions or Copies do not inflate them.
73. As a collector, I want counts to stay visible while navigating and refreshing, so that the sidebar does not repeatedly show a loading state.
74. As a collector, I want counts refreshed after collection changes, so that they remain accurate.
75. As a collector, I want unavailable counts distinguished from zero, so that errors are not mistaken for an empty collection.
76. As a collector, I want the clicked Album artwork to animate into its detail view, so that navigation retains visual context.
77. As a collector, I want the matching artwork transition on the way back when possible, so that I can follow my place in the collection.
78. As a collector, I want other page content to transition too, so that navigation feels cohesive.
79. As a collector who prefers reduced motion, I want motion reduced, so that navigation remains comfortable.
80. As a collector using an unsupported browser, I want normal navigation without shared-element animation, so that the app remains usable.
81. As a keyboard or screen-reader user, I want named controls, operable tabs and menus, and announced status and errors, so that I can complete the same workflows.
82. As a collector on a small screen or at high zoom, I want Edition cards, dialogs, tabs and controls to remain usable, so that I do not need a desktop to manage my collection.
83. As a prototype operator, I want the permitted database reset to be explicit and one-time, so that normal app use never destroys data unexpectedly.
84. As a maintainer, I want the reset's consequences and migration process documented, so that the prototype's breaking change is understood.

## Implementation Decisions

- Use the glossary's Album, Edition, Format, Release, Copy, Library, and
  Wishlist terminology. A Release is a catalog issuing; a Copy is an owned
  physical or digital instance. Streaming subscription access alone is not
  ownership.
- Make the Album view and both collection pickers Edition-first. Show the
  standard Edition first and named Editions alphabetically. Show Edition
  artwork where known and Album artwork as fallback. Confident catalog
  suggestions can appear before they are saved; uncertain Releases remain
  unclassified, accessible, and selectable without a fabricated association.
- Preserve manual Edition creation and Release association correction. Show
  discovery progress and incompleteness without blocking manual entry.
- Record a specific catalog Release optionally. An unspecified-release Library
  selection requires at least one Format and creates one Copy per selected
  Format. An unspecified-release Wishlist selection can specify Formats or any
  Format. A specific Release can be selected despite unknown Format, and a
  multi-Format Release is selected as a whole.
- Store individual owned Copy records capable of representing multiple Copies
  of a specific Release or an unspecified-release Edition. The initial UI
  creates one Copy per selection, discloses existing multiplicity, and does
  not offer quantity management or silently collapse Copies. Removing a
  Release's ownership removes its Copies after the appropriate confirmation.
- Wishlist entries are independent desires, not Copy records. The same Edition
  or Release can be both owned and wished for; offer optional removal of a
  matching wish during Library addition. Do not duplicate an unspecified entry
  merely because a specific Release was selected.
- Use album-wide Library and Wishlist icons for aggregate membership across
  Editions and Releases, including unclassified Releases. An inactive icon
  opens a multi-selection editor; an active icon removes that Album's entries
  from the corresponding list. Edition icons operate at Edition scope only.
  Confirm removal of multiple entries or Copies and warn if the last collection
  entry will delete locally retained collection data or artwork. Leave the other
  list untouched.
- Put secondary Album and Edition operations in clearly scoped three-dot
  menus, including editing individual selections and choosing an exact Release.
  Keep the Library, Wishlist, and Release refresh icons visible. Accessible
  labels, focus handling, dialogs, tabs, status, errors, unsaved-change
  protection, keyboard operation and responsive layouts are required.
- Discover Releases on Album visit without creating collection membership,
  even for unsaved Albums. Show cached and incremental results immediately;
  expose loading, incomplete and failure states with retry. A completed
  discovery is fresh for 30 days. Failed or incomplete discovery must not be
  treated as complete and fresh; preserve existing results. A visible refresh
  icon forces Release discovery; broader metadata refresh remains separate.
- Decouple ordinary catalog cache lifetime from collection membership. Removing
  the last saved entry may remove collection-specific metadata and artwork but
  retains the ordinary catalog cache. Do not let refresh or catalog omissions
  delete saved Copies, wishes, or user-corrected Release associations.
- Label the Album's catalog section Releases. Include All, supported Format,
  and Unknown tabs; a multi-Format Release appears in each applicable tab.
  Apply the same grouping to the optional Release picker. Order each list by
  Release date descending, use available year/month/day precision, put missing
  or unparseable dates last, and use an alphabetical tie-breaker.
- Remove personal released-Format evidence, including its UI, behavior and
  stored data. Retain catalog Release Formats as attributes for browsing and
  selection; do not reinterpret historical evidence as ownership.
- The user permits a one-time reset of the prototype database, including
  existing Library and Wishlist data, Editions, catalog cache, corrections and
  artwork. Make the operation explicit, document its destructive scope and
  backup procedure, and never perform it on ordinary startup, browsing or
  refresh. Do not modify or delete existing migrations; append and review
  migrations for the new model and follow the project's explicit migration
  workflow. Do not execute the reset as part of writing this spec.
- Keep sidebar counts of distinct Albums visible across page navigation and
  during collection-driven refreshes. Refresh after successful membership
  changes; distinguish initial loading and errors from a genuine zero.
- Animate matching artwork between the actual clicked Album card and its
  detail view, including the return where possible, alongside page content
  transitions. Use ordinary navigation when a matching element or browser
  support is unavailable; respect reduced-motion preferences.
- Validate user input at the client and server boundaries using existing
  conventions. Keep catalog requests rate-limited, validate source data, and
  preserve meaningful offline and failure behavior.
- This spec supersedes the earlier requirement to expose and edit personal
  released-Format evidence; it does not change the distinction between an
  Edition and a catalog Release.

## Testing Decisions

- Good tests assert observable user or API behavior, not component internals,
  database layout, animation implementation, or framework details.
- Prefer existing isolated browser workflows as the primary seam: controlled
  catalog responses and temporary storage exercise Edition selection, optional
  Release selection, scoped controls, confirmations, tabs, cached/offline
  behavior, counts, accessibility, and navigation.
- Use existing API and database integration test patterns where necessary to
  establish persistence and edge cases that are difficult to observe reliably
  through the browser: Copy multiplicity, independent Wishlist entries,
  unclassified and unknown-Format Releases, refresh omissions, corrections,
  partial discovery, cache freshness and failures.
- Exercise the explicit reset and append-only migration path with isolated
  representative databases; prove normal startup and refresh are not
  destructive. Never use a developer's real database or a live catalog service
  in tests.
- Verify newest-first sorting with complete, partial, missing and tied dates;
  multi-Format and Unknown tabs; no duplicate unspecified entry; and protection
  of multiple Copies during unrelated edits.
- Verify keyboard/focus behavior, accessible names and status, narrow layouts
  and zoom; verify reduced-motion and unsupported-browser navigation fallbacks.
  Cover shared artwork behavior where the browser supports it without requiring
  implementation-specific animation timing.
- Follow existing Node test runner, browser, isolated database and standalone
  deployment test practices; validate builds, lint, formatting and types under
  repository conventions.

## Out of Scope

- Copy quantity management, copy condition, pricing and other per-Copy details
  in the initial interface.
- Multiple quantities for a Wishlist Release.
- Automatically converting old Edition/Format entries into guessed catalog
  Releases, or preserving old prototype collection data through the reset.
- Treating streaming subscriptions as digital ownership.
- Replacing the catalog provider, adding user accounts, or introducing
  background polling for metadata.

## Further Notes

- A reset is permitted for this prototype but is destructive; arrange a backup
  and make the operation deliberate. No data has been reset by this spec.
- Earlier UI and collection specs describe personal released-Format evidence;
  this spec intentionally replaces that feature, not catalog Format metadata.
