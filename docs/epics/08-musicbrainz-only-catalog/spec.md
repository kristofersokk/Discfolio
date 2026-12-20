# 08: MusicBrainz-only catalog

Status: ready-for-agent

## Problem Statement

Discfolio reads its catalog from both MusicBrainz and Discogs. The Discogs
integration is heavy for what it adds. Its API terms forbid storing its
details and require refetching them within six hours. It needs its own client,
routes, attribution, policy code and an in-memory cache. Linking Discogs
Releases to MusicBrainz Releases needs cross-source matching that must never
move a Copy to the wrong Release. Collectors see a second Release source, extra
attribution and Discogs-only controls that complicate the album page. All of
this costs more than the extra Releases are worth.

## Solution

Remove Discogs from the product completely. MusicBrainz becomes the only
catalog, as recorded in ADR 0004. The album page shows only MusicBrainz
Releases. Copies and wishes that pointed at a Discogs-only Release keep their
Edition and Format but no longer name a specific Release. Discogs research and
API documentation are deleted. Earlier epics are left as a historical record.

## User Stories

1. As a collector, I want the album page to list only MusicBrainz Releases, so that I browse one consistent catalog.
2. As a collector, I want no Discogs section, search or "load more" controls on the album page, so that the page is simpler.
3. As a collector, I want no Discogs attribution or links anywhere in the app, so that nothing points to a source that is no longer used.
4. As a collector, I want source menus to offer only MusicBrainz links and metadata, so that menus show only what applies.
5. As a collector, I want a Copy that pointed at a Discogs-only Release kept as a Copy of its Edition and Format, so that I don't lose anything I own.
6. As a collector, I want a wish that pointed at a Discogs-only Release kept as a wish for its Edition and Format, so that I don't lose anything I want.
7. As a collector, I want no "ambiguous match" or reconciliation flags on Release cards, so that cards stop showing warnings about cross-source matching.
8. As a collector, I want metadata tables to list MusicBrainz values and my corrections only, so that provenance stays clear.
9. As a collector, I want the app to start and work without any Discogs credentials or configuration, so that there is nothing extra to set up.
10. As a maintainer, I want the Discogs client, routes, policy, attribution and reconciliation code deleted, so that there is less code to keep working.
11. As a maintainer, I want the Discogs tests deleted and the other tests updated, so that the suite tests only behaviour that exists.
12. As a maintainer, I want Discogs configuration removed from the environment documentation and deployment files, so that no one sets it up for nothing.
13. As a maintainer, I want the Discogs research and API reference documents deleted, so that the docs describe the current product.
14. As a maintainer, I want the architecture, API, database, roadmap and user-guide docs to no longer mention Discogs, so that the docs match the code.
15. As a maintainer, I want earlier epics left untouched, so that the history of what was built stays readable.
16. As a demo user, I want the demo collection to contain no Discogs-only Releases, so that the demo matches the product.

## Implementation Decisions

- Delete the Discogs catalog client, the Discogs-only API routes (Discogs
  Releases, Discogs selections, Release Discogs links), the Discogs policy
  module, the attribution component and the cross-source reconciliation
  module.
- Release identity is the MusicBrainz ID. Remove the Discogs key from the
  provider-keyed source-ID map. Where the map then has only one possible key,
  keep its shape if removing it would ripple widely; this decision is left to
  implementation and recorded in the issue.
- Metadata provenance keeps the split between catalog values and collector
  corrections (ADR 0002), with MusicBrainz as the only catalog source. Drop
  Discogs as a provenance origin and drop the precedence rule between
  catalogs.
- Data: Copies and Wishlist selections that reference a Discogs-only Release
  have the Release cleared and keep their Edition and Format. Discogs-only
  Releases and stored Discogs IDs are then deleted. Migrations are not
  append-only yet (see the database docs), so this is done by editing the
  existing migrations and seed data. Spec 09 squashes the migrations afterwards
  and existing local databases are recreated.
- Remove Edition suggestions that came only from Discogs format descriptors.
- Remove the Discogs part of the catalog-source menu. The menu keeps its
  MusicBrainz link and metadata table.
- Delete the Discogs research documents and the Discogs API integration
  reference. Remove Discogs from architecture, API, database, deployment,
  roadmap, user-guide and environment docs. ADRs were already squashed into
  ADR 0004. Leave epics 05 and 06 and their issues as they are.
- Remove any Discogs environment variables from configuration loading, Docker
  files and documentation.

## Testing Decisions

- Good tests check what a collector can do through the API routes and pages,
  not which modules exist.
- Delete the tests that only cover Discogs: the client, the Discogs routes,
  Discogs links, Discogs collection saving and reconciliation. Remove the
  Discogs cases from the remaining tests, such as metadata provenance and
  Release discovery.
- The seam for regression is the existing route tests, which use a fake
  MusicBrainz HTTP server and a temporary database: Release discovery, the
  album page data, saving to the Library and Wishlist, and metadata refresh
  must still behave the same for MusicBrainz Releases.
- The existing browser tests for Release discovery and exact-Release
  selections must pass with the Discogs section gone.
- A search of the code, configuration and current docs (outside the earlier
  epics) finds no remaining mention of Discogs.

## Out of Scope

- Adding any other catalog.
- Rewriting earlier epics, specs or issues.
- The squashed migration and automatic migrations (spec 09).
- The generated MusicBrainz schemas and new Release metadata (spec 10).

## Further Notes

ADR 0004 records the decision and its consequences. Spec 09 depends on this
one, so that the squashed migration contains no Discogs leftovers.
