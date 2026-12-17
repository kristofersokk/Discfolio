# 01: Album collection and wishlist prototype

Status: ready-for-agent

## Problem Statement

I want one place to find artists and albums and keep track of the editions and
formats I own or want. The current application is a scaffold: I cannot browse
an artist's albums, search a catalog, save my collection, distinguish
editions, or manage a wishlist.

Catalog releases can represent different formats and pressings of the same
edition. I should not have to identify an exact pressing just to record that
I own an album, and gaps in catalog data should not prevent me from recording
what I know.

## Solution

Build a single-user, self-hosted collection workflow. Search MusicBrainz for
artists and albums, browse an artist's albums, view and correct their editions,
and save editions to a library or wishlist. Track owned, desired, and known
released formats separately. Keep saved data available locally, including when
external services are unavailable.

Provide a responsive sidebar and a shared album detail view. Start on Library,
with Search and Wishlist accessible from the sidebar.

## User Stories

1. As a collector, I want the app to open on my library, so that I see my collection first.
2. As a collector, I want sidebar links to Library, Wishlist, and Search, so that I can move between the main workflows.
3. As a collector using a narrow screen, I want collapsible navigation, so that the app remains usable on my device.
4. As a collector, I want a shared album detail view from search and both lists, so that I manage an album consistently.
5. As a collector, I want to search MusicBrainz, so that I can find albums without entering their metadata manually.
6. As a collector, I want one default search field, so that I can enter artist and album words together.
7. As a collector, I want partial words from an artist and album to match in either order, so that a query such as `radio kid` can find Radiohead's _Kid A_.
8. As a collector, I want optional separate artist and album fields, so that I can refine a search.
9. As a collector, I want a search to run after I pause typing for one second, so that results update without a request for every keystroke.
10. As a collector, I want Enter to submit a search, so that I do not have to wait for the pause.
11. As a collector, I want album-type compilations and live albums included, so that my search covers these kinds of albums.
12. As a collector, I want singles and EPs excluded from this initial search, so that results reflect the agreed album scope.
13. As a collector, I want search results to show album title and artist, so that I can identify the right album.
14. As a collector, I want to see the year and artwork when known, so that I can distinguish results.
15. As a collector, I want to load more search results, so that I am not limited to the first page.
16. As a collector, I want a clear error and retry when catalog search fails or is rate-limited, so that I know what happened.
17. As a collector, I want search results to correspond to my current query, so that an older response does not mislead me.
18. As a collector, I want albums identified by their catalog identity rather than names alone, so that similarly named albums are not silently merged.
19. As a collector, I want to see an album's editions together, so that I can choose the version I own or want.
20. As a collector, I want an album to have a standard edition and named editions, so that ordinary and special versions are distinguishable.
21. As a collector, I want the standard edition label hidden, so that ordinary albums are displayed without unnecessary edition text.
22. As a collector, I want named editions such as deluxe, remastered, and anniversary editions, so that I can represent the versions I recognize.
23. As a collector, I want edition names to be free text, so that I am not constrained by a fixed list.
24. As a collector, I want one named edition per normalized name within an album, so that case or surrounding spaces do not create duplicates.
25. As a collector, I want to rename an edition, so that I can correct my collection.
26. As a collector, I want an edition rename reflected in both lists, so that the same edition remains consistent.
27. As a collector, I want a conflicting edition rename rejected, so that editions are not silently merged.
28. As a collector, I want to create a named edition missing from catalog information, so that I can still save it.
29. As a collector, I want an edition to span multiple releases and formats, so that a deluxe CD and deluxe LP can represent the same edition.
30. As a collector, I want edition suggestions from catalog metadata, so that I do not have to classify everything manually.
31. As a collector, I want uncertain release matches left unclassified, so that an ambiguous release is not silently treated as standard.
32. As a collector, I want to confirm or correct an uncertain match, so that catalog evidence is associated with the right edition.
33. As a collector, I want to save an edition without selecting a specific release, so that catalog detail does not block a simple addition.
34. As a collector, I want to correct a release-to-edition association later, so that I can fix a mistaken match.
35. As a collector, I want catalog-derived format evidence to follow a reassigned release, so that it remains attached to the appropriate edition.
36. As a collector, I want release reassignment to leave my ownership and wishes unchanged, so that catalog corrections do not change my personal records.
37. As a collector, I want large release and edition lists to load incrementally, so that I can start without waiting for every release.
38. As a collector, I want an indication when catalog discovery is incomplete, so that I do not mistake partial results for a complete list.
39. As a collector, I want to record vinyl/LP ownership, so that my vinyl collection is represented.
40. As a collector, I want to record audio CD ownership, so that my CDs are represented.
41. As a collector, I want to record digital ownership, so that owned or downloaded music is represented separately from streaming-only access.
42. As a collector, I want to record cassette ownership, so that my cassette collection is represented.
43. As a collector, I want to select multiple owned formats for an edition, so that one entry represents what I own.
44. As a collector, I want ownership recorded per edition, so that owning a standard CD does not imply owning a deluxe CD.
45. As a collector, I want known released formats distinguished from owned formats, so that catalog availability is not confused with my collection.
46. As a collector, I want missing catalog format evidence treated as unknown, so that the app does not claim a format was never released.
47. As a collector, I want released-format information to mean a format was issued, not that it is currently in stock, so that its meaning is clear.
48. As a collector, I want to add and correct my own evidence that an edition was released in a format, so that I can supplement incomplete catalog data.
49. As a collector, I want to remove my own format evidence without changing ownership or wishes, so that corrections do not erase personal selections.
50. As a collector, I want to record an owned format even if the catalog does not list it, so that missing data cannot block my collection.
51. As a collector, I want unsupported media left unmapped rather than mislabeled, so that format information remains trustworthy.
52. As a collector, I want to add an edition to my library with at least one owned format, so that every library entry represents ownership.
53. As a collector, I want an existing library edition updated rather than duplicated, so that I have one entry per edition.
54. As a collector, I want adding formats to preserve those already owned, so that I do not accidentally lose my selections.
55. As a collector, I want to edit and remove owned formats, so that my library stays accurate.
56. As a collector, I want removing the last owned format to remove the library entry, so that an entry never implies ownership without a format.
57. As a collector, I want to add an edition to my wishlist, so that I can remember what I want.
58. As a collector, I want to specify one or more desired formats, so that I can record my interests.
59. As a collector, I want to leave desired formats unspecified when any format is acceptable, so that I can make a flexible wish.
60. As a collector, I want to wish for an edition with no known released formats, so that I need not invent format information.
61. As a collector, I want one wishlist entry per edition, so that repeated additions do not create duplicates.
62. As a collector, I want re-adding a wished-for edition to open its existing selections, so that I can choose how to change them.
63. As a collector, I want multiple desired formats to express interest without automatic fulfillment rules, so that the app does not assume whether I need one or all.
64. As a collector, I want an edition in both my library and wishlist, so that I can own one format and wish for another.
65. As a collector, I want to wish for a format I already own, so that I can seek a replacement or upgrade.
66. As a collector, I want my wishes to remain until I edit or remove them, so that adding ownership does not discard a wish.
67. As a collector, I want to remove a library or wishlist entry independently, so that changes to one list do not erase the other.
68. As a collector, I want my saved editions grouped by album, so that related editions are easy to find.
69. As a collector, I want saved albums ordered alphabetically by title, so that I can browse the lists consistently.
70. As a collector, I want an edition-specific cover when available and an album cover as fallback, so that the displayed artwork is useful.
71. As a collector, I want a missing or representative cover not to prevent saving, so that exact pressing artwork is unnecessary.
72. As a collector, I want saved data to survive restarts, so that my collection is persistent.
73. As a collector, I want saved library and wishlist entries browsable without MusicBrainz, so that I can use my collection during an outage.
74. As a collector, I want to edit and remove saved entries offline, so that catalog availability does not control my personal data.
75. As a collector, I want successfully cached artwork for saved albums available offline, so that my saved lists retain their covers.
76. As a collector, I want unsaved search artwork excluded from the app's persistent artwork cache, so that only saved albums occupy that cache.
77. As a collector, I want source metadata refreshed only when I request it, so that my saved data is not silently changed.
78. As a collector, I want manual edition corrections and format evidence preserved during refresh, so that my work is not overwritten.
79. As a collector, I want edition metadata retained while another edition of the same album is saved, so that removing list membership does not immediately erase corrections.
80. As a collector, I want a warning before removing an album's final saved entry, so that I understand its local metadata and cached artwork will be deleted.
81. As a collector, I want the final removal to delete that album's local metadata and cached artwork, so that unused saved data does not accumulate.
82. As a collector, I want a storage or save failure reported clearly, so that I do not mistake an unsuccessful change for a saved one.
83. As a collector, I want Album and Artist search tabs with Album selected initially, so that I can choose what to find.
84. As a collector, I want artist search to match partial names and aliases, so that I can find artists without their exact catalog names.
85. As a collector, I want artist results to show available identifying details, so that I can distinguish artists with the same name.
86. As a collector, I want the search text carried between the default tabs, so that I can reuse a query.
87. As a collector, I want advanced album search to supply its artist field when I switch to Artist search, so that I can reuse the relevant text.
88. As a collector, I want both advanced album fields restored on returning, so that I do not lose my album search.
89. As a collector, I want artist search to use the same debounce, Enter, paging, and error handling as album search, so that searching is consistent.
90. As a collector, I want to open an artist page from search, so that I can browse that artist's albums.
91. As a collector, I want albums credited to an artist at the album level, including collaborations, so that I can see the artist's catalog.
92. As a collector, I want albums linked only through band membership, production, or track performance excluded, so that the page reflects album credits.
93. As a collector, I want album-type live albums and compilations included and singles and EPs excluded, so that browsing matches album search.
94. As a collector, I want unofficial and bootleg albums included, so that legitimate parts of a collection are not silently hidden.
95. As a collector, I want album groups containing only pseudo-releases excluded, so that title translations are not presented as separate issued albums.
96. As a collector, I want to open a listed album's shared detail view, so that I can inspect editions and manage its library or wishlist entries.
97. As a collector, I want identifiable artist credits on albums to link to artist pages, so that I can navigate from my saved albums or search results.
98. As a collector, I want each identifiable artist in a collaboration linked separately, so that I can browse either artist.
99. As a collector, I want artist albums ordered by release year, oldest first, so that I can browse a chronological discography.
100. As a collector, I want equal-year albums and albums without a year ordered alphabetically, with unknown years last, so that the ordering is predictable.
101. As a collector, I want available albums shown while the catalog loads, so that I do not wait for the complete discography before browsing.
102. As a collector, I want incomplete results marked and re-sorted as albums arrive, so that I know older albums may still appear.
103. As a collector, I want remaining catalog pages loaded automatically while viewing an artist, so that the discography becomes complete without repeated requests.
104. As a collector, I want Back from an album to preserve the artist page's loaded list and position, so that I can continue browsing.
105. As a collector, I want library and wishlist indicators on artist albums, so that I can recognize saved albums without implying every edition is owned.
106. As a collector, I want to see known saved albums for an artist offline, with the list marked incomplete, so that I can still browse my collection.
107. As a collector, I want eligible saved albums missing from a completed catalog result marked as saved-only, so that changed catalog credits do not hide them.
108. As a collector, I want partial or failed catalog loading distinguished from confirmed absence, so that I am not misled about saved-only albums.
109. As a collector, I want artist-page failures and retries clearly presented, so that I can distinguish an outage from an empty discography.
110. As a collector, I want artists identified by their catalog IDs rather than names alone, so that similarly named artists remain distinct.
111. As a collector, I want an option to remove an edition from my wishlist when I mark it as owned, so that I can clear a wish I no longer need.

## Implementation Decisions

- Keep the initial product single-user and self-hosted, without accounts or
  shared libraries. MusicBrainz is the initial catalog; new albums originate
  there, while editions may be added manually under a found album.
- Use the accepted SQLite and MikroORM architecture: decorator-free entities,
  repositories, reviewed migrations, Node.js server-side persistence, and
  plain data at client boundaries. Preserve existing database and standalone
  deployment behavior.
- Model albums, artists and album-level artist credits, editions, source
  releases and their edition associations, known released-format evidence,
  owned formats, wishlist selections, and cached artwork. Preserve MusicBrainz
  release-group and artist identifiers, including artist identities on saved
  album credits, and enough source identity to correct release associations.
- Treat the standard edition as the single unnamed edition of an album.
  Normalize named edition comparisons by case and surrounding whitespace;
  reject conflicts rather than merging. Renames affect the shared edition,
  not separate copies in each list.
- Keep catalog-derived and user-supplied format evidence distinguishable.
  Unknown is not unavailable, and source evidence is not ownership. Support
  vinyl/LP, CD, digital, and cassette; do not map unsupported media to them.
- Store library and wishlist membership independently, with at most one entry
  of each kind per edition. Library entries require at least one owned format.
  An empty desired-format selection means any format; do not infer automatic
  fulfillment from the selected formats.
- When marking a wishlisted edition as owned, offer an explicit option to
  remove that edition from the wishlist. Leave the wish unchanged unless the
  collector chooses removal, and do not remove it if saving ownership fails.
  Other editions' wishes remain unchanged.
- Search has Album and Artist tabs, defaulting to Album. Album search supports
  partial artist and album words together in either order; advanced fields
  separate them. Artist search matches partial names and aliases and shows
  available disambiguation details. Carry the default query between tabs; from
  advanced Album search use the artist field and restore both advanced fields
  on return. Debounce typing by one second and also support Enter. Prevent
  stale responses from replacing newer results.
- Album search and artist pages include album-type live albums, compilations,
  unofficial releases, and bootlegs; exclude singles, EPs, and groups
  containing only pseudo-releases. Do not treat unknown or incomplete release
  status as proof that a group is pseudo-release-only.
- Link identifiable album artist credits to artist pages, including each
  credit in a collaboration. Artist pages include albums credited to the artist
  as a whole, not albums linked solely through band membership, production, or
  individual track performance. Open listed albums in the shared detail view.
- Show artist albums oldest-first by release year, alphabetically for ties,
  with unknown years last and alphabetical. Automatically fetch catalog pages
  while the artist page is open, displaying progress and re-sorting the
  explicitly incomplete list as results arrive. Preserve the loaded list and
  position when returning from an album.
- Show library and wishlist indicators when any edition is saved, without
  implying that all editions or formats are owned. Show eligible saved albums
  with matching artist IDs offline and mark the discography incomplete. Also
  show eligible saved matches absent from a completed catalog result as
  saved-only; incomplete or failed loading must not be presented as confirmed
  catalog absence.
- Respect MusicBrainz API identification and rate-limiting requirements
  independently of the UI debounce. Load additional search and release
  results incrementally and communicate partial discovery, errors, and retry.
- Suggest edition associations only when supported by available metadata;
  leave uncertain releases unclassified for user confirmation or correction.
  Saving an edition must not require choosing an individual release.
- Keep saved information and successfully fetched saved-album artwork local.
  Show edition-specific artwork when available, falling back to album artwork;
  representative artwork is acceptable. Do not persistently cache artwork for
  unsaved search results.
- Refresh catalog metadata only on explicit request. Preserve manual edition
  corrections and user-supplied format evidence, and keep saved entries
  editable when external services are unavailable.
- Retain unlisted edition metadata while the album has another saved entry.
  After confirmation, removing its final library or wishlist entry deletes
  local album metadata, edition corrections, and cached artwork.
- Use a responsive sidebar, Library as the starting page, alphabetically
  ordered album-grouped lists, and one shared album detail view. Album title
  and artist come from MusicBrainz rather than manual editing in this version.

## Testing Decisions

- Prefer tests of observable behavior at the highest practical seam. Avoid
  tests coupled to component internals, private helpers, or implementation
  details.
- Add a browser-level harness exercising the real application with an
  isolated temporary SQLite database and controllable MusicBrainz and artwork
  responses. Use the same seam for the main search, edition, library,
  wishlist, offline, refresh, and deletion workflows; do not rely on live
  external services.
- Cover partial combined searches, advanced search, Enter and debounce, stale
  responses, paging, rate limits, errors, and retry. Verify that displayed
  results correspond to the current query.
- Cover artist and alias search, tab switching and advanced-field restoration,
  disambiguation, credited collaborations and exclusions, album and artist
  navigation, and the shared album detail view.
- Cover artist pagination and progress, re-sorting incomplete results,
  chronological and unknown-year ordering, library and wishlist indicators,
  offline saved albums, saved-only matches, and incomplete or failed catalog
  loads. Verify pseudo-release-only groups are excluded without discarding
  bootlegs or treating unknown status as confirmed exclusion.
- Cover standard and named editions, normalized name conflicts, uncertain
  matches, release reassignment, unknown and manually corrected format
  evidence, and saving without selecting an individual release.
- Cover multiple owned and desired formats, duplicate additions, both-list
  membership, already-owned wishes, optional wishlist removal when marking
  an edition owned, independent removal, and the final-entry warning and
  cleanup. Verify persistence across restart, offline editing,
  artwork caching boundaries, and manual corrections surviving refresh.
- Keep focused lower-level tests where they provide meaningful coverage of
  failure cases or migrations. Existing Node tests provide prior art for
  calling route handlers, using isolated temporary SQLite databases, checking
  failures, applying migrations, reopening data, and testing standalone
  preparation. Verify standalone deployment when changing persistence.

## Out of Scope

- Price discovery, current stock or sales availability, and price sources.
- MP3 CD and other unsupported formats; individual copies, quantities,
  conditions, and exact-pressing ownership.
- Fully manual album creation, tracklists, artist following, artist biographies
  and photos, notes, ratings, acquisition dates, and purchase prices.
- Accounts, shared libraries, automatic wishlist fulfillment, dedicated list
  sorting and filtering controls, and an edition-merge tool.

## Further Notes

MusicBrainz release groups represent the album-level catalog identity, while
individual releases may differ by format, country, or other details.
Edition grouping can therefore be uncertain and must remain correctable.
MusicBrainz and artwork availability do not define whether an edition exists
or whether a user owns it.

MusicBrainz browse results are not guaranteed to be in chronological order.
The artist page therefore sorts the albums currently loaded and labels the
discography incomplete until all pages have been fetched.

The agreed prototype scope and terminology are also recorded in the
[roadmap](../../docs/roadmap.md) and [glossary](../../docs/glossary.md).
