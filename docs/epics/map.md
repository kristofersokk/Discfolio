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
| [38: Retro findings: Linux tests, the test queue and design rounds](38-retro-findings-linux-tests-test-queue-and-design-rounds/spec.md) | 36         | ready-for-agent |

Epics 08 to 13 are run one after another, even where their specs allow some
overlap. Spec 07 touches nearly every file, so 08 waits for it to avoid
conflicts. Spec 10 changes the baseline migration from 09.

## Open follow-ups

| Issue                                                                                                                                                                        | Status       |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------ |
| [20/05: Retry on the Artist page loses the keyboard focus](20-search-and-refresh-controls/issues/05-discography-retry-loses-focus.md)                                        | needs-triage |
| [21/05: Safari may forget the sidebar state after 7 days](21-collapsible-sidebar/issues/05-safari-may-forget-the-sidebar-state.md)                                           | needs-triage |
| [21/06: Phone bar labels are cut with large text on a narrow phone](21-collapsible-sidebar/issues/06-phone-bar-labels-cut-with-large-text.md)                                | needs-triage |
| [22/10: Fit the Album page's top panel at tablet width and with large text](22-visual-consistency-pass/issues/10-fit-the-album-panel-at-tablet-width-and-with-large-text.md) | needs-triage |
| [23/06: Keep the focus after undoing a move](23-ui-follow-ups/issues/06-keep-the-focus-after-undoing-a-move.md)                                                              | needs-triage |
| [23/07: Fit the retry in small failed covers](23-ui-follow-ups/issues/07-fit-the-retry-in-small-failed-covers.md)                                                            | needs-triage |
| [23/08: Keep the row buttons beside a long Release title](23-ui-follow-ups/issues/08-keep-the-row-buttons-beside-a-long-release-title.md)                                    | needs-triage |
| [24/12: Drop the Release scope of classifications](24-catalog-and-edition-correctness/issues/12-drop-the-release-scope-of-classifications.md)                                | needs-triage |
| [24/13: Retry busy MusicBrainz answers longer](24-catalog-and-edition-correctness/issues/13-retry-busy-musicbrainz-answers-longer.md)                                        | needs-triage |
| [24/14: Treat dropped credits and label fields as incomplete](24-catalog-and-edition-correctness/issues/14-treat-dropped-credits-and-label-fields-as-incomplete.md)          | needs-triage |
| [24/16: Notice Releases that an Album no longer has](24-catalog-and-edition-correctness/issues/16-notice-releases-that-an-album-no-longer-has.md)                            | needs-triage |
| [24/18: Show a Copy whose Release moved to another Album](24-catalog-and-edition-correctness/issues/18-show-a-copy-whose-release-moved-to-another-album.md)                  | needs-triage |
| [24/19: Refuse a save from an out-of-date Edition dialog](24-catalog-and-edition-correctness/issues/19-refuse-a-save-from-an-out-of-date-edition-dialog.md)                  | needs-triage |
| [24/20: Treat an incomplete discovery as fresh for a while](24-catalog-and-edition-correctness/issues/20-treat-an-incomplete-discovery-as-fresh-for-a-while.md)              | needs-triage |
| [24/21: Say when search or a discography lost an item](24-catalog-and-edition-correctness/issues/21-say-when-search-or-a-discography-lost-an-item.md)                        | needs-triage |
| [27/03: Keep long Commons credits short](27-artist-image-sources/issues/03-keep-long-commons-credits-short.md)                                                               | needs-triage |
| [27/04: Decide on the PDM-owner licence name](27-artist-image-sources/issues/04-decide-on-the-pdm-owner-licence-name.md)                                                     | needs-triage |
| [32/03: Check image bytes before storing them](32-image-caching-follow-ups/issues/03-check-image-bytes-before-storing.md)                                                    | needs-triage |
| [32/04: Keep focus when Retry removes its own button](32-image-caching-follow-ups/issues/04-keep-focus-when-retry-removes-its-button.md)                                     | needs-triage |
| [32/05: Finish a failed image request](32-image-caching-follow-ups/issues/05-finish-a-failed-image-request.md)                                                               | needs-triage |
| [36/12: Keep a ticket worktree that has no commits yet](36-retro-findings-ci-results-and-ticket-landing/issues/12-keep-a-ticket-worktree-without-commits.md)                 | needs-triage |
