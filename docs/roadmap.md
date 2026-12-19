# Roadmap

This is a working plan for a solo prototype, not a release commitment. Update
it as work progresses; use commits to record implementation history. GitHub
issues and pull requests are optional, not prerequisites.

## Current state

The application has Library and Wishlist placeholders, MusicBrainz album
search and detail pages, a health endpoint, and a SQLite connectivity check.
Collection tracking, artist browsing, and price search are not implemented.

Discogs API integration has resolved its initial terms and endpoint documentation gate.
Review the current Discogs API Terms and developer documentation again on
2027-06-20. The review must cover freshness, storage, attribution, image
restrictions, and commercial-distribution clauses before relying on new terms
or provider behavior. Discfolio is intended to remain a non-commercial,
self-hosted Docker application distributed under the MIT license.

## Planned collection prototype

These are agreed outcomes for a single-user, self-hosted prototype; album
search and the navigation shell are implemented, while collection and artist
workflows remain. Accounts and shared libraries are out of scope.

### Navigation and search

- Start on Library, with sidebar navigation to Library, Wishlist, and Search;
  collapse navigation on narrow screens. Open an album's shared detail view
  from search or either list.
- Search uses one query for Artists and Albums, displaying Artist results
  before Album results. It submits on Enter or searches after a one-second
  pause. Each result type has independent pagination and recovery so a failure
  cannot hide the other results. MusicBrainz requests remain rate-limited
  independently of search debouncing.
- Search and artist pages include album-type release groups, including live,
  compilation, unofficial, and bootleg albums, but exclude singles, EPs, and
  groups containing only pseudo-releases. Identify albums and artists by their
  MusicBrainz IDs, not matching names alone.

### Artist browsing

- Open an artist page from artist search or an identifiable album artist
  credit, including individual credits on collaborations. Show albums credited
  to that artist as a whole, including collaborations, but not albums linked
  only through band membership, production, or individual track performance.
- Open any listed album in the shared album detail view. Mark albums with
  library or wishlist entries without implying all editions or formats are
  owned. Returning from an album preserves the artist page's loaded list and
  position.
- Default to newest-first release year, alphabetically within a year, with
  unknown years last and alphabetically ordered. Offer oldest-first and
  title-sorted views plus text filtering; filtering and sorting stay available
  as catalog pages load and the visible list updates.
- Cache completed discographies and scroll position for return navigation.
  Resume incomplete discovery from saved progress, distinguish incomplete and
  failed results, and provide deliberate refresh without hiding cached results.
- Save artist identities with saved album credits. Offline, show matching saved
  albums and clearly indicate that the discography is incomplete. Also show
  eligible saved albums absent from the completed catalog result as saved-only;
  incomplete or failed loading must not imply catalog absence.

### Albums, editions, and formats

- An album has one standard edition and may have named editions such as deluxe
  or anniversary. Hide the standard edition label. Named editions use free
  text and are unique within an album, ignoring case and surrounding spaces.
- An edition can span releases in multiple formats; a specific pressing,
  country, or catalog number is not required to save it. Suggest editions from
  MusicBrainz metadata, leave uncertain matches unclassified, and let the user
  confirm or correct them. Permit manually named editions and allow release
  associations to be corrected later.
- Load large release and edition lists incrementally, indicating when they are
  incomplete. Reassigning a source release changes its catalog association,
  not the user's ownership or wishes.
- Support vinyl/LP, CD, digital, and cassette. Digital ownership excludes
  streaming subscription access alone. Catalog Release Formats describe the
  issuing and are separate from owned Copies. Incomplete catalog data must not
  prevent recording an owned Copy.
- Grouped collection cards use Album-level artwork rather than implicitly
  selecting one of the grouped Editions. Reuse that displayed image during
  Album navigation; Edition-specific artwork is reserved for an explicitly
  selected Edition. Release browsing uses only the exact Release front cover
  and never substitutes Album or another Release artwork; collection artwork
  can be representative rather than an exact match for a Copy.

### Library and wishlist

- Group saved editions under their albums, ordered alphabetically by album
  title. Each edition has at most one entry in each list. Renaming an edition
  affects both lists; reject conflicting edition names rather than merging.
- Record one or more owned formats per library edition. Adding formats keeps
  existing ownership; removing the last owned format removes that edition
  from the library without changing its wishlist entry.
- A wishlist entry can specify multiple desired formats or accept any format.
  Its selections record interest without defining whether one or all formats
  are required. Re-adding an existing wish opens its selections for editing.
- An edition can be in both lists, and a desired format can already be owned.
  Ownership does not automatically remove or change a wish; when marking a
  wishlisted edition as owned, offer to remove it from the wishlist.
- Filter both lists by Format and by Album title, Artist, or Edition name;
  sort by Album title, Artist, or date added. Keep album counts independent of
  filters, and retain filter and sort state in the URL.
- Record dates for new Copies and Wishlist selections. Editing an entry
  preserves its date; removing and adding it again starts a new date. Legacy
  entries without dates remain undated.

### Persistence and offline use

- Keep saved entries and metadata locally so they remain browsable and editable
  without MusicBrainz. Refresh source metadata only on request, preserving
  manual edition corrections, Copies, and Wishlist selections. Preserve
  metadata values and provenance independently per field: user values and
  unknown legacy values are not overwritten by refreshes, and MusicBrainz is
  the displayed default when both MusicBrainz and Discogs provide a field.
- Cache artwork only for albums stored locally, not unsaved search results.
  Retain unlisted edition metadata while another edition of the album remains
  saved. Warn before removing the final library or wishlist entry: doing so
  removes the album's local metadata and edition corrections; cached artwork
  remains.

### Deferred

Price discovery, MP3 CDs, other unsupported formats, tracklists, artist
following, artist biographies and photos, notes, ratings, purchase prices, and
an edition-merge tool are outside this first workflow. New albums initially
come from MusicBrainz; manual edition creation is supported, but fully manual
album creation is deferred.

## Open questions

- Which price sources are available and appropriate for the prototype?
- Which additional formats, copy-level details, and collection features are
  worth adding after the first workflow?

Break implementation into short checklists if useful, and remove or update
them as the plan changes. Record significant trade-offs in the relevant
documentation.
