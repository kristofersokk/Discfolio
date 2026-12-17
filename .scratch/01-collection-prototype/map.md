# 01: Collection prototype implementation map

## Decisions-so-far

- Local Markdown is the implementation tracker.
- Tickets 01-10 are resolved; [ticket 10](./issues/10-show-saved-albums-on-artist-pages.md)
  records saved artist-page albums and validation.
- [Ticket 11](./issues/11-add-library-and-wishlist-grid-layout.md) records
  responsive collection grids and validation. [Ticket 13](./issues/13-offer-wishlist-removal-when-marking-owned.md)
  records optional Wishlist removal and validation. Ticket 12 preserves format
  checks in generated migrations.
- [Ticket 15](./issues/15-resume-large-metadata-refreshes.md) records bounded
  refresh and retry. [Ticket 18](./issues/18-preserve-saved-album-eligibility-evidence.md)
  records persistent, confirmed eligibility evidence. Ticket 21 aligns
  catalog/artwork metadata with the existing SQLite schema. Ticket 16 uses
  monotonic timing for browser rate-limit assertions. Ticket 17 batches
  positive artist-release eligibility hints while retaining complete
  per-group fallback for uncertain results.
  Ticket 22 uses explicit card navigation with independent nested links.

## Issue order

1. [Search for albums](./issues/01-search-for-albums.md) - resolved
2. [Save standard editions to Library](./issues/02-save-standard-editions-to-library.md) - resolved
3. [Manage Wishlist entries](./issues/03-manage-wishlist-entries.md) - resolved
4. [Manage named editions](./issues/04-manage-named-editions.md) - resolved
5. [Correct released-format evidence](./issues/05-correct-released-format-evidence.md) - resolved
6. [Classify catalog releases into editions](./issues/06-classify-catalog-releases.md) - resolved
7. [Cache artwork for saved albums](./issues/07-cache-saved-album-artwork.md) - resolved
8. [Refresh saved catalog metadata](./issues/08-refresh-saved-catalog-metadata.md) - resolved
9. [Search artists and browse discographies](./issues/09-search-artists-and-browse-discographies.md) - resolved
10. [Show saved albums on artist pages](./issues/10-show-saved-albums-on-artist-pages.md) - resolved
11. [Add a grid layout](./issues/11-add-library-and-wishlist-grid-layout.md) - resolved
12. [Preserve format constraints](./issues/12-preserve-format-constraints-in-generated-migrations.md) - resolved
13. [Offer wishlist removal](./issues/13-offer-wishlist-removal-when-marking-owned.md) - resolved
14. [Prevent database inclusion in standalone output](./issues/14-prevent-database-in-standalone-output.md) - resolved
15. [Make large metadata refreshes resumable](./issues/15-resume-large-metadata-refreshes.md) - resolved
16. [Investigate browser rate-limit timing](./issues/16-investigate-browser-rate-timing.md) - resolved
17. [Optimize large artist discography discovery](./issues/17-optimize-artist-discography-discovery.md) - resolved
18. [Preserve saved album eligibility evidence](./issues/18-preserve-saved-album-eligibility-evidence.md) - resolved
19. [Spot-check collection workflows with a screen reader](./issues/19-spot-check-screen-reader-workflows.md) - needs-triage
20. [Screen-reader check for optional wishlist removal](./issues/20-screen-reader-check-wishlist-removal.md) - needs-triage
21. [Investigate generated cache table rebuilds](./issues/21-investigate-generated-cache-table-rebuilds.md) - resolved
22. [Make search results and album cards clickable](./issues/22-make-result-and-album-cards-clickable.md) - resolved
