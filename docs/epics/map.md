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

| Epic                                                                                                                           | Blocked by | Status          |
| ------------------------------------------------------------------------------------------------------------------------------ | ---------- | --------------- |
| [01: Album collection and wishlist prototype](01-collection-prototype/spec.md)                                                 |            | resolved        |
| [02: Refine the Discfolio experience](02-ui-refinement/spec.md)                                                                | 01         | resolved        |
| [03: Edition-first collection management](03-edition-first-collection/spec.md)                                                 | 02         | resolved        |
| [04: Refine collection browsing, Album details, and artwork caching](04-ui-artwork-refinement/spec.md)                         | 03         | resolved        |
| [05: Improve collection browsing and catalog inspection](05-collection-catalog-experience/spec.md)                             | 04         | resolved        |
| [06: Real catalog collection experience](06-real-catalog-collection-experience/spec.md)                                        | 05         | resolved        |
| [07: Path-alias imports](07-path-alias-imports/spec.md)                                                                        |            | resolved        |
| [08: MusicBrainz-only catalog](08-musicbrainz-only-catalog/spec.md)                                                            | 07         | resolved        |
| [09: Linear automatic migrations](09-linear-automatic-migrations/spec.md)                                                      | 08         | resolved        |
| [10: Generated MusicBrainz schemas and Release metadata](10-generated-musicbrainz-schemas-and-release-metadata/spec.md)        | 09         | resolved        |
| [11: Derived Editions](11-derived-editions/spec.md)                                                                            | 10         | resolved        |
| [12: Releases list and shared format selector](12-releases-list-and-shared-format-selector/spec.md)                            | 11         | resolved        |
| [13: Skeleton and spinner loading states](13-skeleton-and-spinner-loading-states/spec.md)                                      | 12         | resolved        |
| [14: Agent workflow and checks](14-agent-workflow-and-checks/spec.md)                                                          | 13         | resolved        |
| [15: Collection dialog clarity](15-collection-dialog-clarity/spec.md)                                                          | 14         | resolved        |
| [16: Retro findings: checks, guardrails and design rounds](16-retro-findings-checks-and-design-rounds/spec.md)                 | 15         | resolved        |
| [25: Agent session reliability](25-agent-session-reliability/spec.md)                                                          | 16         | resolved        |
| [17: Demo cover art and demo page](17-demo-cover-art-and-demo-page/spec.md)                                                    | 25         | resolved        |
| [18: Shared components and buttons](18-shared-components-and-buttons/spec.md)                                                  | 17         | resolved        |
| [19: External image caching](19-external-image-caching/spec.md)                                                                | 18         | resolved        |
| [28: Check levels](28-check-levels/spec.md)                                                                                    | 19         | resolved        |
| [29: Faster full check](29-faster-full-check/spec.md)                                                                          | 28         | resolved        |
| [30: Retro findings: claims on main, check hook and term placement](30-retro-findings-claims-and-check-hook/spec.md)           | 28         | resolved        |
| [34: Retro findings: one check per ticket and conventions by agent](34-retro-findings-one-check-and-agent-conventions/spec.md) | 29, 30     | resolved        |
| [31: Retro findings: hook processes, map conflicts, check overlap and shells](31-retro-findings-hooks-maps-and-shells/spec.md) | 34         | resolved        |
| [35: Retro findings: test-first proof, CI and shorter conventions](35-retro-findings-test-first-ci-and-conventions/spec.md)    | 31         | resolved        |
| [33: Retro findings: triage hand-off and the status tool](33-retro-findings-triage-and-status-tool/spec.md)                    | 31         | resolved        |
| [26: Tooling and test hardening](26-tooling-and-test-hardening/spec.md)                                                        | 31         | resolved        |
| [27: Artist image sources](27-artist-image-sources/spec.md)                                                                    | 26         | ready-for-agent |
| [32: Image caching follow-ups](32-image-caching-follow-ups/spec.md)                                                            | 27         | ready-for-agent |
| [20: Search and refresh controls](20-search-and-refresh-controls/spec.md)                                                      | 32         | ready-for-agent |
| [21: Collapsible sidebar](21-collapsible-sidebar/spec.md)                                                                      | 20         | ready-for-agent |
| [22: Visual consistency pass](22-visual-consistency-pass/spec.md)                                                              | 21         | ready-for-agent |
| [23: UI follow-ups](23-ui-follow-ups/spec.md)                                                                                  | 22         | ready-for-agent |
| [24: Catalog and Edition correctness](24-catalog-and-edition-correctness/spec.md)                                              | 23         | ready-for-agent |

Epics 08 to 13 are run one after another, even where their specs allow some
overlap. Spec 07 touches nearly every file, so 08 waits for it to avoid
conflicts. Spec 10 changes the baseline migration from 09.

## Open follow-ups

| Issue                                                                                                                                                                           | Status       |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------ |
| [26/16: Keep a leaving result card inside a narrower window](26-tooling-and-test-hardening/issues/16-keep-a-leaving-card-inside-a-narrower-window.md)                           | needs-triage |
| [26/17: Start only one demo at a time](26-tooling-and-test-hardening/issues/17-start-only-one-demo-at-a-time.md)                                                                | needs-triage |
| [33/05: Keep the epic map formatted when a follow-up is removed](33-retro-findings-triage-and-status-tool/issues/05-keep-the-epic-map-formatted-when-a-follow-up-is-removed.md) | needs-triage |
| [33/06: Refuse a blocker cycle](33-retro-findings-triage-and-status-tool/issues/06-refuse-a-blocker-cycle.md)                                                                   | needs-triage |
| [34/07: Tell a file restore from a bare double dash](34-retro-findings-one-check-and-agent-conventions/issues/07-tell-a-file-restore-from-a-bare-double-dash.md)                | needs-triage |
| [34/08: Close the older gaps of the branch guard](34-retro-findings-one-check-and-agent-conventions/issues/08-close-the-older-gaps-of-the-branch-guard.md)                      | needs-triage |
| [34/09: Check that installed dependencies match the lockfile](34-retro-findings-one-check-and-agent-conventions/issues/09-check-that-dependencies-match-the-lockfile.md)        | needs-triage |
| [35/07: Match worktree folders exactly in worktree:clean](35-retro-findings-test-first-ci-and-conventions/issues/07-match-worktree-folders-exactly.md)                          | needs-triage |
| [35/08: Name the failing tests of a review fix](35-retro-findings-test-first-ci-and-conventions/issues/08-name-failing-tests-of-a-review-fix.md)                                | needs-triage |
