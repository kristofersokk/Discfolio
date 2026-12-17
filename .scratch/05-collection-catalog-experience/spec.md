# 05: Improve collection browsing and catalog inspection

Status: ready-for-agent

## Problem Statement

Collection browsing and catalog inspection feel inconsistent and require too
much navigation. Search separates Artists from Albums, lists lack useful
filtering and sorting, and returning to an Artist can misleadingly report an
incomplete discography. Artwork flickers during navigation, Edition cards and
dialogs are inconsistent, and infrequently used refresh actions compete with
everyday actions.

Collectors also need to inspect catalog sources and find physical Releases
that may be missing from MusicBrainz, without mistaking representative
artwork, ambiguous matches, or uncertain color guesses for facts. Messages
should be concise and useful without hiding failures.

## Solution

Provide unified Album and Artist search, consistent list controls, useful
catalog-source menus, calmer feedback, and smooth accessible transitions.
Restore cached browsing state rather than unnecessarily reloading it. Make
Release cards easier to scan with exact front artwork, reliable record counts,
and locally inferred vinyl colors only where the evidence supports them. Add
optional Discogs discovery and source-labeled physical-format details alongside
MusicBrainz. Preserve collection data, offline behavior, user corrections, and
the distinctions between Albums, Editions, Releases, Copies, and Formats.

## User Stories

1. As a collector, I want one search box for Artists and Albums, so that I do not have to choose a search type first.
2. As a collector, I want Artist and Album results visibly distinguished, so that I know what each result opens.
3. As a collector, I want Artist results followed by Album results, so that the mixed search is easy to scan.
4. As a collector, I want either kind of search result to remain visible if the other request fails, so that a partial failure does not hide useful matches.
5. As a collector, I want to retry and load more Artists or Albums independently, so that one result type does not block the other.
6. As a collector, I want search to work on submission or after a pause, so that I can search in the way I prefer.
7. As a collector, I want Library Formats presented as segmented tabs, so that filtering takes one clear action.
8. As a collector, I want the Wishlist to offer the same Format controls, so that I can find records I want in a particular Format.
9. As a collector, I want wishes for any Format included under each specific Format, so that flexible wishes are not hidden.
10. As a collector, I want an All tab, so that I can return to the complete list.
11. As a collector, I want to find unknown owned Formats, so that incomplete collection data remains visible.
12. As a collector, I want to filter my Library and Wishlist by Album, Artist, or Edition name, so that I can find a specific entry.
13. As a collector, I want only matching Editions shown under a filtered Album, so that each result explains why it matched.
14. As a collector, I want to sort both collection lists by title, Artist, or date added, so that I can browse them in useful orders.
15. As a collector, I want the existing title order by default, so that existing browsing behavior remains familiar.
16. As a collector, I want newly added entries dated accurately, so that date sorting reflects when I added them.
17. As a collector, I want older entries with unknown dates retained and sorted last, so that the application does not invent history.
18. As a collector, I want editing an entry to preserve its added date, so that ordinary corrections do not make it appear new.
19. As a collector, I want a removed and later re-added entry to receive a new date, so that its latest addition is represented.
20. As a collector, I want filters and sorting restored when I return from an Album or reload a page, so that I do not lose my place.
21. As a collector, I want a clear empty or no-matches state, so that I can distinguish an empty collection from restrictive filters.
22. As a collector, I want collection counts to remain independent of list filters, so that they continue to describe the full collection.
23. As a collector, I want an Artist's discography sorted newest-first by default, so that I can find recent Albums quickly.
24. As a collector, I want unknown Album years last and ties ordered by title, so that discography order remains predictable.
25. As a collector, I want to filter a discography and sort by title or year in either direction, so that I can find Albums in a long list.
26. As a collector, I want filtering and sorting to work while more catalog pages load, so that I can browse without waiting for completion.
27. As a collector, I want an Artist's cached discography and scroll position restored when I return, so that I do not wait for the same catalog again.
28. As a collector, I want an incomplete discography to resume rather than start over, so that prior progress is not lost.
29. As a collector, I want genuinely incomplete or failed discographies identified honestly, so that missing data is not mistaken for catalog absence.
30. As a collector, I want to refresh an Artist's discography deliberately, so that I can request updated catalog information when needed.
31. As a collector, I want the current Artist's credit shown without a self-link, so that the discography avoids redundant navigation.
32. As a collector, I want collaborator credits to remain navigable, so that I can explore other Artists.
33. As a collector, I want Album metadata refresh and Release refresh in the Album's three-dot menu, so that rare actions do not clutter the page.
34. As a collector, I want those refresh actions separately named, so that I know what each action does.
35. As a collector, I want to add an Edition from the Editions section, so that the action is not confused with Album collection actions.
36. As a collector, I want Edition cards to share the Library's visual language, so that collection views feel coherent.
37. As a collector, I want Edition cards to have balanced backgrounds and spacing, so that they are easy to scan at any screen size.
38. As a collector, I want Releases displayed directly rather than in a redundant disclosure, so that I can see them immediately.
39. As a collector, I want a bounded, scrollable Release list, so that a long catalog does not dominate the Album page.
40. As a collector, I want Release Format tabs to stay outside the scrolling list, so that filters remain accessible.
41. As a collector, I want to filter Releases by title, country, and date, so that I can narrow down a large catalog.
42. As a collector, I want to sort Releases by date or title, so that I can compare them in a useful order.
43. As a collector, I want Releases ordered newest-first by default, so that the existing default remains predictable.
44. As a collector, I want filtering to acknowledge incomplete Release discovery, so that filtered results do not imply a complete catalog.
45. As a collector, I want each Release card to show its own front cover, so that I can identify the issuing visually.
46. As a collector, I want a placeholder when the exact Release has no front cover, so that another Release's artwork is not misrepresented.
47. As a collector, I want an LP count when the source identifies the number of LPs, so that I can distinguish one- and two-record Releases.
48. As a collector, I want other known vinyl counts distinguished from LP counts, so that a 7-inch record is not described as an LP.
49. As a collector, I want incomplete medium data to leave the count unstated, so that I do not see a misleading total.
50. As a collector, I want eligible vinyl Releases analyzed for color automatically, so that I can identify colored pressings without a separate action.
51. As a collector, I want image analysis performed locally, so that my artwork is not sent to an external analysis service.
52. As a collector, I want all eligible Medium images considered, so that the result can use the best available evidence.
53. As a collector, I want confidently inferred colors identified as inferred, so that I do not mistake analysis for source-provided facts.
54. As a collector, I want no inferred color shown when the image evidence is inconclusive, so that missing or ambiguous images do not imply black vinyl.
55. As a collector, I want Release artwork and browsing to remain responsive during analysis, so that color detection does not block normal use.
56. As a collector, I want analysis results reused, so that revisiting a Release does not repeat unnecessary work.
57. As a collector, I want Artist, Album, Edition, and Release source actions in three-dot menus, so that I can inspect their catalog sources without cluttering the interface.
58. As a collector, I want an Album's source action to open its MusicBrainz release group, so that I inspect the correct catalog entity.
59. As a collector, I want a Release's MusicBrainz source action, when available, to open its own MusicBrainz Release, so that I can debug exact catalog data.
60. As a collector, I want an Edition's menu to identify its associated Releases, so that I can inspect their sources without implying the Edition has its own MusicBrainz ID.
61. As a collector, I want external-service actions to open in a new tab, so that my place in Discfolio is preserved.
62. As a collector, I want normal in-app navigation to remain direct, so that external-link menus do not slow ordinary browsing.
63. As a collector, I want successful operations and errors reported in concise toasts, so that I receive useful feedback without verbose alerts.
64. As a collector, I want form errors attached to their fields and actionable retries retained, so that I can recover from failures.
65. As a collector, I want modal buttons separated consistently, so that actions are easy to distinguish and activate.
66. As a collector, I want dialogs and backdrops to fade in and out, so that opening and closing them feels smooth.
67. As a collector, I want artwork changes to crossfade only when the replacement is ready, so that image slots do not flicker.
68. As a collector, I want an Album opened from a collection card to retain its displayed artwork during navigation, so that the transition remains continuous.
69. As a collector, I want the displayed artwork reused without silently selecting an Edition I did not choose, so that the interface does not imply a different selection.
70. As a collector, I want clear missing-artwork or retry states when an image definitively fails, so that old artwork is not shown as if it were current.
71. As a motion-sensitive collector, I want reduced-motion settings respected, so that transitions do not cause discomfort.
72. As a collector, I want both horizontal and vertical scrollbars styled consistently, so that scrollable content fits the application.
73. As a keyboard or screen-reader user, I want the controls, menus, statuses, and dialogs to remain accessible, so that I can complete the same workflows.
74. As a collector using a small screen, I want filters, menus, artwork, and long lists to remain usable, so that I can browse without horizontal page overflow.
75. As a collector, I want collection edits and manual Release associations preserved when source data refreshes, so that catalog updates do not overwrite my decisions.
76. As a collector, I want to discover Discogs Releases alongside MusicBrainz Releases, so that I can find pressings missing from MusicBrainz.
77. As a collector, I want to use an unambiguous MusicBrainz-to-Discogs Release link, so that matching does not depend on guessing from a title or barcode.
78. As a collector, I want multiple Discogs links treated as ambiguous, so that details from an uncertain match are not presented as belonging to my Release.
79. As a collector, I want source-provided Repress and Reissue descriptors and format text identified as Discogs data, so that I can distinguish source information from image-based inference.
80. As a collector, I want Discogs-only Releases to remain distinguishable and usable in my collection, so that missing MusicBrainz entries do not prevent tracking a pressing.
81. As a collector, I want Discogs failures or missing credentials to leave MusicBrainz and my saved collection usable, so that one service does not block the rest of the application.
82. As a collector, I want incomplete or ambiguous Discogs discovery identified honestly, so that possible duplicates or missing links are not mistaken for definitive catalog facts.
83. As a collector, I want to know whether each catalog detail came from MusicBrainz, Discogs, or my own correction, so that I can judge and manage conflicting information.
84. As a collector, I want my corrections and their provenance preserved across refreshes and offline use, so that catalog updates do not silently replace them.
85. As a collector, I want physical record sizes shown separately from Album, EP, and Single classifications, so that I do not confuse a record's size with its release type.
86. As a collector, I want dialog text inputs to be visibly identifiable before focus, so that I can find where to enter an Edition name.

## Implementation Decisions

- An Album corresponds to a MusicBrainz Album-type release group. An Artist
  has a MusicBrainz identity. A Release can have a MusicBrainz identity, a
  Discogs identity, or an explicitly linked identity from each source. An
  Edition is a local grouping that can contain multiple Releases and may have
  none; do not invent an Edition-specific catalog identity.
- Provide optional Discogs integration alongside MusicBrainz. Keep credentials
  on the server and out of client responses and logs; make missing or invalid
  credentials recoverable without disabling the existing application. Verify
  authentication, endpoints, and pagination before enabling it. Initially
  schedule Discogs requests through a shared process-wide queue at no more
  than one request per second, independently of the MusicBrainz queue. Respect
  stricter upstream limits and retry guidance, including backoff on rate
  limiting; do not block MusicBrainz results or browsing on Discogs.
- Request MusicBrainz URL relationships and use a Release's Discogs
  relationship to extract the Discogs release ID when exactly one distinct
  valid Release link is present and no conflicting or invalid Discogs link
  remains. Validate the relationship type, host, and release URL; do not use
  a MusicBrainz URL UUID or a Discogs master ID as a release ID. Treat
  multiple distinct Discogs Release links as ambiguous: do not automatically
  match or enrich from any of them. Also treat conflicting links involving
  multiple MusicBrainz Releases as ambiguous. Missing, invalid, conflicting,
  or multiple links are not proof that an equivalent Release does not exist.
  Do not silently merge by title, barcode, catalog number, or other heuristics.
- Use a valid Discogs master link on the MusicBrainz release group, when
  present, to discover its paginated Discogs Releases. Also permit an
  explicitly initiated Discogs search for candidates when that link is
  absent. A master link identifies a candidate set, not an exact Release or
  local Edition. Show source identities, incomplete and failure states, and
  possible duplicates without automatically merging unlinked or ambiguous
  candidates. Preserve independent source pagination and retry behavior.
- Permit collectors to inspect and explicitly add a Discogs-only Release to
  an Album's Edition, Library, or Wishlist without fabricating a MusicBrainz
  UUID. Keep source identities and associations distinct, support existing
  MusicBrainz Releases and selections, and use append-only migrations for
  necessary model changes. Adding an unlinked candidate does not confirm a
  match to a MusicBrainz Release. Preserve user decisions during refresh and
  make saved Discogs-only selections available offline.
- When a later unambiguous MusicBrainz link identifies an existing
  Discogs-only Release, link the identities automatically if at most one of
  the two records has saved collection data. If both have saved Copies,
  Wishlist selections, or Edition assignments, present a duplicate and offer
  an explicit merge with a preview and confirmation. Resolve conflicting
  Edition assignments explicitly; never choose one silently. A confirmed
  merge preserves every Copy, distinct Wishlist selection, added date, user
  correction, source value, and source identity, and updates references
  atomically. Do not silently deduplicate Copies or discard Wishlist details.
  Ambiguous or conflicting catalog links are not eligible for automatic
  linking or a suggested match. If a previously used catalog link later
  becomes missing or ambiguous, retain saved associations and flag the
  uncertainty rather than silently splitting or deleting collection data;
  stop presenting Discogs details as a confirmed match to that MusicBrainz
  Release until the uncertainty is resolved.
- Track the provenance of each stored and displayed metadata field, not just
  each Release: MusicBrainz, Discogs, user, locally inferred, or unknown.
  Retain source-specific identifiers and values separately when sources
  disagree; expose the origin of the displayed value and do not relabel an
  inference as a source fact. Record user edits as user-provided. Do not invent
  provenance for legacy data that cannot be reliably identified; preserve its
  value and mark its source unknown. This does not add new editing controls.
- Preserve user-provided values over catalog refreshes. For fields supplied
  by both catalogs, use MusicBrainz as the default displayed value when
  available, otherwise Discogs; source-specific fields retain their own
  source. Missing data, a failed fetch, or a refresh from one provider must
  not erase another provider's values or user corrections. Preserve both
  source values where they disagree so the displayed choice is explainable.
  For unknown-provenance legacy values, preserve possible user corrections
  rather than assuming they are safe to replace on refresh.
- Design provenance and refresh behavior to support future user editing of
  metadata fields, without adding field-editing controls in this spec.
  Future user-provided values must remain distinguishable from catalog values
  and survive source refreshes.
- Show Discogs-provided Repress and Reissue tags as distinct, attributed
  source descriptions. Show the original format free text, including color
  or weight descriptions, as Discogs text rather than asserting that all color
  words describe the vinyl. Do not infer an original pressing from absent
  tags, infer black from absent color, or guess reissues from dates. Keep
  source-provided descriptions distinct from local image-based color
  inference; never overwrite user corrections with either.
- Apply the existing local catalog caching and explicit-refresh behavior to
  Discogs metadata and saved selections as well as MusicBrainz, including
  offline use. Track discovery freshness independently for each source and
  do not let an incomplete or failed Discogs refresh mark it complete.
  Preserve existing MusicBrainz and user-maintained offline workflows
  independently of Discogs. Do not use Discogs images for artwork or color
  analysis in this integration.
- Show the required “Data provided by Discogs.” notice directly beside
  Discogs API data, linked to the corresponding Discogs page without
  `nofollow`, and provide the required application trademark disclaimer.
- Replace the Album/Artist selector and advanced search with a single query.
  Search both entity types, retain independent pagination, retries, and
  partial results, and show Artists before Albums. Preserve source query
  semantics, validation, debouncing, and MusicBrainz rate limits.
- Use accessible, keyboard-operable segmented Format controls for Library,
  Wishlist, and Releases. Library matches owned Copies, including unknown
  Formats; Wishlist matches desired Formats, with an any-Format wish matching
  every specific Format. Preserve distinct Album counts independent of filters.
- Filter collection entries by Album title, Artist, and Edition name; include
  an Album if any entry matches and show only matching entries. Sort by Album
  title by default, with Artist and date-added alternatives. For date sorting,
  use the newest matching entry for each Album and put unknown dates last.
  Preserve filters and sorting on return and reload using shareable URL state
  where practical. Show appropriate empty and no-match states.
- Store the actual added date of new Copies and Wishlist selections without
  fabricating historical values. Editing or re-adding an existing entry does
  not reset its date; removing it and adding it later creates a new date.
  Preserve existing data, support existing collection representations and
  database upgrades, and use append-only migrations.
- Restore complete cached discographies and scroll positions within the
  browsing session without automatic reload. Resume genuinely incomplete work
  from its progress, preserve saved-only and offline behavior, and provide
  manual refresh. Show incomplete or failed states honestly. Default to newest
  year first, title as the tie-breaker, and unknown years last; provide text
  filtering and title/year sorting including reverse year order. Render the
  current Artist's own credit as text and retain collaborator links.
- Present Release Formats as segmented controls and remove the collapsible
  Release disclosure. Keep controls outside a vertically scrollable list with
  a target maximum height of roughly 24rem, capped to fit small screens.
  Provide text filtering by title, country, and date and date/title sorting;
  retain newest-first as the default. Do not imply that an incomplete list is
  complete. Preserve Release assignment and collection operations.
- Move metadata and Release refresh into the Album-level three-dot menu as
  separate actions, preserving their existing availability and retry behavior.
  Place Add edition beside the Editions heading. Reuse shared card structure
  where genuinely common to Library and Editions, with consistent backgrounds,
  spacing, responsive layout, and existing Edition controls.
- Put all external-service actions in the relevant three-dot menu, including
  Artist, Album, Edition, and Release actions. Label destinations clearly and
  open them in a new tab. Offer Discogs source links where available, without
  presenting ambiguous links as confirmed matches. An Edition menu lists its
  associated Releases and available source links with distinguishing labels
  and offers no such action when none are associated. In-app navigation
  remains direct.
- Show each Release's actual front cover, never an Album or other Release
  fallback on that card. Show a placeholder for confirmed missing front art
  and an explicit recoverable failure when retrieval fails. Other contexts may
  continue to use appropriately identified representative artwork. A
  Discogs-only Release without permitted exact front art uses a placeholder.
- Retain medium-level information from MusicBrainz rather than collapsing it
  solely to broad Formats. Count physical vinyl media, not A/B sides. Show
  `1 LP`, `2 LP`, and so on only when the source identifies LP media; a
  12-inch record is not necessarily an LP or an EP. Label a 12-inch record
  as such, and show an EP designation when the source identifies it as an EP.
  Do not count CDs or 7-inch records as LPs. For other known vinyl media show
  a vinyl count without calling it an LP. Omit counts when source data is
  incomplete or insufficient. Preserve cached data and manually assigned
  Editions when obtaining missing medium information.
- Present known physical vinyl sizes, such as 7-inch, 10-inch, and 12-inch,
  separately from source-provided release classifications such as Album, EP,
  and Single. Preserve source and entity scope: a release-group classification
  describes the group, while a Release-specific descriptor describes that
  Release. Show only supported classifications, allow more than one where
  the source provides them, and do not infer one from physical size or record
  count. This does not expand Album search to non-Album release groups.
- Automatically evaluate available Medium images for every discovered vinyl
  Release with eligible non-Discogs images while the Album page is open,
  including Releases outside the viewport. Run image analysis locally,
  consider multiple Medium images, bound downloads and processing concurrency,
  cache results, and do not delay front artwork or normal browsing.
  Eligible source-image downloads are permitted;
  sending images to external analysis services is not.
- Establish reliability using representative local image fixtures before
  shipping inferred colors. Show only confidently supported inferred colors,
  identify them as inferred, and show no inferred color when images are
  absent, ambiguous, conflicting, or otherwise insufficient. Never assume
  black because no color is known. If reliable detection cannot be validated,
  leave inferred labels unshipped and report the limitation. No user color
  correction is included.
- Reuse the artwork already displayed during Album navigation. In grouped
  cards, preserve the displayed image without silently choosing another
  Edition. For image changes throughout the application, retain the previous
  image until the replacement is ready and crossfade; after a definitive
  failure, show the appropriate placeholder or retry state. Respect reduced
  motion, including for dialog and backdrop entry and exit.
- Show concise success and operation-error toasts. Keep inline field
  validation, loading and incomplete statuses, empty states, accessible
  announcements, and persistent retry controls where necessary for recovery.
  Make dialog text inputs visibly identifiable before focus, including any
  New Edition name field in a dialog, without relying on placeholder text.
  Leave a consistent gap between dialog buttons and style horizontal and
  vertical scrollbars without compromising native scrolling or contrast.
- Preserve keyboard operation, focus management, screen-reader status,
  responsive layouts, and existing collection and offline semantics. Update
  conflicting roadmap guidance and other directly affected documentation.

## Testing Decisions

- Prefer externally observable behavior over implementation details. Use
  browser journeys as the highest practical seam, with controlled catalog
  and artwork responses and isolated collection data rather than live
  services.
- Extend the existing search, Artist, collection, Release-discovery,
  Edition-selection, and artwork-transition browser-test patterns. Cover
  independent search failures and pagination; filter combinations, unknown
  Formats, flexible wishes, sorting and restored URL state; complete and
  partial discography revisits; source menus; Release scrolling, counts and
  art; toasts, retries, and accessible interactions.
- Exercise delayed, missing, failed, and changing artwork, including
  Wishlist-to-Album transitions, grouped Editions, multiple image slots, and
  reduced-motion behavior. Verify the prior image is not mistaken for the
  requested replacement after a definitive failure.
- Use existing catalog-service, artwork, collection, and migration test seams
  for medium parsing and LP counts; additions, edits, removals and unknown
  historical dates; data-preserving upgrades and refreshes; cache reuse;
  bounded automatic analysis; and upstream failures. Include mixed-format,
  incomplete, 7-inch, 10-inch, 12-inch, and multiple-record examples. Verify
  sizes and Album, EP, and Single classifications remain independent, including
  missing, conflicting, and mixed-size source data.
- Exercise Discogs integration using controlled MusicBrainz and Discogs
  responses: zero, one, multiple, invalid, and conflicting Release links;
  release versus master IDs; missing master links and explicit search;
  independent pagination, duplicate candidates, rate limits, authentication
  failures, partial results, and retries. Verify no heuristic or ambiguous
  auto-merge, preserve MusicBrainz browsing when Discogs is unavailable, and
  check the request interval and rate-limit backoff.
- Cover later unambiguous links between existing source records, including
  one and two saved sides, conflicting Edition assignments, explicit merge
  confirmation and cancellation, and a link becoming ambiguous after a
  merge. Verify Copy counts, Wishlist details, dates, source values, and user
  corrections survive without silent deduplication.
- Cover Discogs-only Release selection and refresh, source-specific identity,
  existing collection migration and offline preservation. Test field-level
  provenance, conflicting values, user corrections surviving refresh,
  unknown legacy provenance, independent source failures and freshness,
  attributed Repress/Reissue tags, original free text, missing data, and
  separation from inferred colors. Verify cache reuse, source notices, and
  that Discogs artwork is neither downloaded nor used for analysis.
- Evaluate local image analysis with representative permitted fixtures,
  including black, colored, transparent, multicolored, sleeve/label-only,
  conflicting, and missing Medium images. Verify conservative omission of
  uncertain results and that no image is transmitted to an external analysis
  service. Do not claim reliability from a trivial fixture or a few successes.
- Inspect phone, tablet, desktop, and 200% zoom layouts. Check keyboard access,
  focus restoration, unfocused text-input visibility, screen-reader
  announcements, color contrast, native scrollbar usability, and reduced
  motion. Run the repository's applicable lint, formatting, type-check,
  tests, build, and persistence checks.

## Out of Scope

- A Release-detail page or a gallery of back, Medium, and other artwork.
- Guessing reissues from dates, automatic heuristic cross-catalog merging,
  and Discogs artwork ingestion or image analysis.
- User editing or correction of detected vinyl colors.
- New metadata field-editing controls; these are planned for a future spec.
- External AI image analysis, fabricated historical added dates, or asserting
  a color from a front or back cover alone.
- New collection ownership semantics, new Formats, price discovery, accounts,
  a music player, tracklists, or unrelated catalog redesign.
- Creating implementation tickets or implementing this spec as part of
  publishing it.

## Further Notes

This spec extends [the earlier UI and artwork refinement](../04-ui-artwork-refinement/spec.md).
The earlier implementation has been merged into `main`; build on its UI and
artwork cache changes without discarding them.

The decisions here supersede the earlier Album/Artist search tabs, Library
Format dropdown, absence of Wishlist Format filtering, collapsible Release
list, and Release-to-Album artwork fallback specifically on Release cards.
Automatic Medium-image analysis for discovered vinyl Releases also supersedes
the earlier restriction against proactive catalog artwork downloads for this
specific purpose. Other earlier requirements remain applicable where they do
not conflict.

MusicBrainz describes both sides of a vinyl record as normally belonging to one
medium: https://musicbrainz.org/doc/Release. The existing roadmap's old search,
discography-order, artwork, and deferred-filter guidance must be reconciled
when the feature is implemented.

See [Discogs catalog research](../../docs/research/discogs-catalog.md) for
source relationships, evidence, and API terms. This spec uses the existing
local caching and offline approach for Discogs despite the retention and
freshness questions described there.
