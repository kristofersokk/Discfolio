# Epic map

This map lists every epic in implementation order, with its blockers and
status. It is the place to find the next spec to implement. Each epic's own
`map.md` tracks its issues.

## How to use it

- Statuses use the strings in
  [triage labels](../agents/triage-labels.md), plus `claimed` and `resolved`
  from the [issue tracker workflow](../agents/issue-tracker.md).
- The next epic to implement is the first one in this table that is
  `ready-for-agent` and whose blockers are all `resolved`.
- Claim it as [Starting an epic](../conventions/coordinator.md#starting-an-epic)
  describes, and set it to `resolved` once it meets
  [Landing an epic](../conventions/coordinator.md#landing-an-epic).
- An agent asked to implement several specs works on every ready epic at the
  same time, as the
  [coordinator conventions](../conventions/coordinator.md#several-epics-at-a-time)
  describe, until no epic is ready and unblocked. It stops and reports when an epic is blocked by one
  that is not `resolved`, or when an epic's status is `needs-info` or
  `ready-for-human`.
- Follow-up issues left open in a resolved epic are listed under
  [Open follow-ups](#open-follow-ups). They do not block later epics.

## Epics

| Epic                                                                                                                                    | Blocked by | Status          |
| --------------------------------------------------------------------------------------------------------------------------------------- | ---------- | --------------- |
| [01: Album collection and wishlist prototype](01-collection-prototype/spec.md)                                                          |            | resolved        |
| [02: Refine the Discfolio experience](02-ui-refinement/spec.md)                                                                         | 01         | resolved        |
| [03: Edition-first collection management](03-edition-first-collection/spec.md)                                                          | 02         | resolved        |
| [04: Refine collection browsing, Album details, and artwork caching](04-ui-artwork-refinement/spec.md)                                  | 03         | resolved        |
| [05: Improve collection browsing and catalog inspection](05-collection-catalog-experience/spec.md)                                      | 04         | resolved        |
| [06: Real catalog collection experience](06-real-catalog-collection-experience/spec.md)                                                 | 05         | resolved        |
| [07: Path-alias imports](07-path-alias-imports/spec.md)                                                                                 |            | resolved        |
| [08: MusicBrainz-only catalog](08-musicbrainz-only-catalog/spec.md)                                                                     | 07         | resolved        |
| [09: Linear automatic migrations](09-linear-automatic-migrations/spec.md)                                                               | 08         | resolved        |
| [10: Generated MusicBrainz schemas and Release metadata](10-generated-musicbrainz-schemas-and-release-metadata/spec.md)                 | 09         | resolved        |
| [11: Derived Editions](11-derived-editions/spec.md)                                                                                     | 10         | resolved        |
| [12: Releases list and shared format selector](12-releases-list-and-shared-format-selector/spec.md)                                     | 11         | resolved        |
| [13: Skeleton and spinner loading states](13-skeleton-and-spinner-loading-states/spec.md)                                               | 12         | resolved        |
| [14: Agent workflow and checks](14-agent-workflow-and-checks/spec.md)                                                                   | 13         | resolved        |
| [15: Collection dialog clarity](15-collection-dialog-clarity/spec.md)                                                                   | 14         | resolved        |
| [16: Retro findings: checks, guardrails and design rounds](16-retro-findings-checks-and-design-rounds/spec.md)                          | 15         | resolved        |
| [25: Agent session reliability](25-agent-session-reliability/spec.md)                                                                   | 16         | resolved        |
| [17: Demo cover art and demo page](17-demo-cover-art-and-demo-page/spec.md)                                                             | 25         | resolved        |
| [18: Shared components and buttons](18-shared-components-and-buttons/spec.md)                                                           | 17         | resolved        |
| [19: External image caching](19-external-image-caching/spec.md)                                                                         | 18         | resolved        |
| [28: Check levels](28-check-levels/spec.md)                                                                                             | 19         | resolved        |
| [29: Faster full check](29-faster-full-check/spec.md)                                                                                   | 28         | resolved        |
| [30: Retro findings: claims on main, check hook and term placement](30-retro-findings-claims-and-check-hook/spec.md)                    | 28         | resolved        |
| [34: Retro findings: one check per ticket and conventions by agent](34-retro-findings-one-check-and-agent-conventions/spec.md)          | 29, 30     | resolved        |
| [31: Retro findings: hook processes, map conflicts, check overlap and shells](31-retro-findings-hooks-maps-and-shells/spec.md)          | 34         | resolved        |
| [35: Retro findings: test-first proof, CI and shorter conventions](35-retro-findings-test-first-ci-and-conventions/spec.md)             | 31         | resolved        |
| [33: Retro findings: triage hand-off and the status tool](33-retro-findings-triage-and-status-tool/spec.md)                             | 31         | resolved        |
| [26: Tooling and test hardening](26-tooling-and-test-hardening/spec.md)                                                                 | 31         | resolved        |
| [36: Retro findings: CI results, ticket landing and commit subjects](36-retro-findings-ci-results-and-ticket-landing/spec.md)           | 26, 33, 35 | resolved        |
| [27: Artist image sources](27-artist-image-sources/spec.md)                                                                             | 26         | resolved        |
| [32: Image caching follow-ups](32-image-caching-follow-ups/spec.md)                                                                     | 27         | resolved        |
| [20: Search and refresh controls](20-search-and-refresh-controls/spec.md)                                                               | 32         | resolved        |
| [21: Collapsible sidebar](21-collapsible-sidebar/spec.md)                                                                               |            | resolved        |
| [22: Visual consistency pass](22-visual-consistency-pass/spec.md)                                                                       | 20, 21     | resolved        |
| [23: UI follow-ups](23-ui-follow-ups/spec.md)                                                                                           | 22         | resolved        |
| [24: Catalog and Edition correctness](24-catalog-and-edition-correctness/spec.md)                                                       | 27         | resolved        |
| [37: One queue for database writes](37-one-queue-for-database-writes/spec.md)                                                           | 24         | resolved        |
| [38: Retro findings: Linux tests, the test queue and design rounds](38-retro-findings-linux-tests-test-queue-and-design-rounds/spec.md) | 36         | resolved        |
| [39: Catalog follow-ups](39-catalog-follow-ups/spec.md)                                                                                 |            | resolved        |
| [40: Interface and image follow-ups](40-interface-and-image-follow-ups/spec.md)                                                         |            | resolved        |
| [41: Album wishes and a direct Wishlist](41-album-wishes-and-direct-wishlist/spec.md)                                                   | 39, 40     | ready-for-agent |
| [42: Artist page](42-artist-page/spec.md)                                                                                               | 39, 40     | ready-for-agent |
| [43: Release filters and Edition names](43-release-filters-and-edition-names/spec.md)                                                   | 41         | ready-for-agent |
| [44: Retro findings: focus, design coverage and waiting](44-retro-findings-focus-design-coverage-and-waiting/spec.md)                   |            | ready-for-agent |
| [45: Split the largest source files](45-split-the-largest-source-files/spec.md)                                                         | 41, 42, 43 | ready-for-agent |

Epics 08 to 13 are run one after another, even where their specs allow some
overlap. Spec 07 touches nearly every file, so 08 waits for it to avoid
conflicts. Spec 10 changes the baseline migration from 09.

## Open follow-ups

| Issue                                                                                                                                                                             | Status       |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------ |
| [38/08: Clean up Linux tests that were stopped by force](38-retro-findings-linux-tests-test-queue-and-design-rounds/issues/08-clean-up-linux-tests-that-were-stopped-by-force.md) | needs-triage |
| [39/09: Keep the focus when a dialog save fails](39-catalog-follow-ups/issues/09-keep-the-focus-when-a-dialog-save-fails.md)                                                      | needs-triage |
| [39/10: Do not ask for a retry when a stored cover is gone](39-catalog-follow-ups/issues/10-do-not-ask-for-a-retry-when-a-stored-cover-is-gone.md)                                | needs-triage |
| [39/12: Do not let a stale dialog undo what another tab changed](39-catalog-follow-ups/issues/12-do-not-let-a-stale-dialog-undo-another-tab.md)                                   | needs-triage |
| [39/14: Do not let abandoned searches hold up a new one](39-catalog-follow-ups/issues/14-do-not-let-abandoned-searches-hold-up-a-new-one.md)                                      | needs-triage |
| [40/11: Show that a retried Album artwork loads](40-interface-and-image-follow-ups/issues/11-show-that-a-retried-album-artwork-loads.md)                                          | needs-triage |
| [40/13: Finish failed Album artwork requests](40-interface-and-image-follow-ups/issues/13-finish-failed-album-artwork-requests.md)                                                | needs-triage |
| [40/14: Leave room beside the expanded sidebar with large text](40-interface-and-image-follow-ups/issues/14-leave-room-beside-the-sidebar-with-large-text.md)                     | needs-triage |
| [40/18: Keep the focus on the Search page buttons](40-interface-and-image-follow-ups/issues/18-keep-the-focus-on-the-search-page-buttons.md)                                      | needs-triage |
