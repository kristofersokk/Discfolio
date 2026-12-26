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
- Claim it by setting `claimed` here and in its spec's `Status:` line. When it
  is implemented and every check that the
  [conventions](../conventions.md) list passes locally, set `resolved` in both
  places.
- An agent asked to implement several specs repeats this until no epic is
  ready and unblocked. It stops and reports when an epic is blocked by one
  that is not `resolved`, or when an epic's status is `needs-info` or
  `ready-for-human`.
- Follow-up issues left open in a resolved epic are listed under
  [Open follow-ups](#open-follow-ups). They do not block later epics.

## Epics

| Epic                                                                                                                    | Blocked by | Status          |
| ----------------------------------------------------------------------------------------------------------------------- | ---------- | --------------- |
| [01: Album collection and wishlist prototype](01-collection-prototype/spec.md)                                          |            | resolved        |
| [02: Refine the Discfolio experience](02-ui-refinement/spec.md)                                                         | 01         | resolved        |
| [03: Edition-first collection management](03-edition-first-collection/spec.md)                                          | 02         | resolved        |
| [04: Refine collection browsing, Album details, and artwork caching](04-ui-artwork-refinement/spec.md)                  | 03         | resolved        |
| [05: Improve collection browsing and catalog inspection](05-collection-catalog-experience/spec.md)                      | 04         | resolved        |
| [06: Real catalog collection experience](06-real-catalog-collection-experience/spec.md)                                 | 05         | resolved        |
| [07: Path-alias imports](07-path-alias-imports/spec.md)                                                                 |            | resolved        |
| [08: MusicBrainz-only catalog](08-musicbrainz-only-catalog/spec.md)                                                     | 07         | resolved        |
| [09: Linear automatic migrations](09-linear-automatic-migrations/spec.md)                                               | 08         | resolved        |
| [10: Generated MusicBrainz schemas and Release metadata](10-generated-musicbrainz-schemas-and-release-metadata/spec.md) | 09         | resolved        |
| [11: Derived Editions](11-derived-editions/spec.md)                                                                     | 10         | resolved        |
| [12: Releases list and shared format selector](12-releases-list-and-shared-format-selector/spec.md)                     | 11         | resolved        |
| [13: Skeleton and spinner loading states](13-skeleton-and-spinner-loading-states/spec.md)                               | 12         | resolved        |
| [14: Agent workflow and checks](14-agent-workflow-and-checks/spec.md)                                                   | 13         | resolved        |
| [15: Collection dialog clarity](15-collection-dialog-clarity/spec.md)                                                   | 14         | resolved        |
| [16: Retro findings: checks, guardrails and design rounds](16-retro-findings-checks-and-design-rounds/spec.md)          | 15         | resolved        |
| [25: Agent session reliability](25-agent-session-reliability/spec.md)                                                   | 16         | resolved        |
| [17: Demo cover art and demo page](17-demo-cover-art-and-demo-page/spec.md)                                             | 25         | resolved        |
| [18: Shared components and buttons](18-shared-components-and-buttons/spec.md)                                           | 17         | resolved        |
| [19: External image caching](19-external-image-caching/spec.md)                                                         | 18         | resolved        |
| [20: Search and refresh controls](20-search-and-refresh-controls/spec.md)                                               | 19         | ready-for-agent |
| [21: Collapsible sidebar](21-collapsible-sidebar/spec.md)                                                               | 20         | ready-for-agent |
| [22: Visual consistency pass](22-visual-consistency-pass/spec.md)                                                       | 21         | ready-for-agent |
| [23: UI follow-ups](23-ui-follow-ups/spec.md)                                                                           | 22         | ready-for-agent |
| [24: Catalog and Edition correctness](24-catalog-and-edition-correctness/spec.md)                                       | 23         | ready-for-agent |

Epics 08 to 13 are run one after another, even where their specs allow some
overlap. Spec 07 touches nearly every file, so 08 waits for it to avoid
conflicts. Spec 10 changes the baseline migration from 09.

## Open follow-ups

| Issue                                                                                                                                                                                    | Status       |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------ |
| [09/07: Migration generator misreads table-level CHECK constraints](09-linear-automatic-migrations/issues/07-generator-misreads-table-level-checks.md)                                   | needs-triage |
| [09/08: Release discovery entity omits its foreign key](09-linear-automatic-migrations/issues/08-release-discovery-entity-omits-its-foreign-key.md)                                      | needs-triage |
| [10/06: Drop the pre-schema leniencies from the narrowed schemas](10-generated-musicbrainz-schemas-and-release-metadata/issues/06-drop-pre-schema-leniencies-from-narrowed-schemas.md)   | needs-triage |
| [10/07: Measure the Release browse against MusicBrainz](10-generated-musicbrainz-schemas-and-release-metadata/issues/07-measure-the-release-browse-against-musicbrainz.md)               | needs-triage |
| [10/10: Decide how to show MusicBrainz "none" values](10-generated-musicbrainz-schemas-and-release-metadata/issues/10-decide-how-to-show-musicbrainz-none-values.md)                     | needs-triage |
| [10/11: Keep the Release actions menu beside long titles on phones](10-generated-musicbrainz-schemas-and-release-metadata/issues/11-keep-the-release-actions-menu-beside-long-titles.md) | needs-triage |
| [10/12: Treat other dropped list items as incomplete](10-generated-musicbrainz-schemas-and-release-metadata/issues/12-treat-other-dropped-list-items-as-incomplete.md)                   | needs-triage |
| [11/05: Tell apart an emptied Edition that a Copy or wish keeps](11-derived-editions/issues/05-tell-apart-a-kept-emptied-edition.md)                                                     | needs-triage |
| [11/09: Keep a rename when its Edition is removed](11-derived-editions/issues/09-keep-a-rename-when-its-edition-is-removed.md)                                                           | needs-triage |
| [11/10: Tell apart a derived name that matches a rename](11-derived-editions/issues/10-tell-apart-a-derived-name-that-matches-a-rename.md)                                               | needs-triage |
| [11/11: Count tracks, not recordings, in Edition names](11-derived-editions/issues/11-count-tracks-not-recordings-in-edition-names.md)                                                   | needs-triage |
| [11/12: Keep derivation from removing an Edition being saved to](11-derived-editions/issues/12-keep-derivation-from-removing-an-edition-being-saved.md)                                  | needs-triage |
| [12/05: Remove nested thin borders elsewhere in the app](12-releases-list-and-shared-format-selector/issues/05-remove-nested-thin-borders-elsewhere.md)                                  | needs-triage |
| [12/06: Show which Releases the collector moved](12-releases-list-and-shared-format-selector/issues/06-show-which-releases-the-collector-moved.md)                                       | needs-triage |
| [16/12: Scope page-wide skeleton counts in browser tests](16-retro-findings-checks-and-design-rounds/issues/12-scope-page-wide-skeleton-counts.md)                                       | needs-triage |
| [16/13: Fail fast when the demo exits before it is ready](16-retro-findings-checks-and-design-rounds/issues/13-fail-fast-when-the-demo-exits-before-ready.md)                            | needs-triage |
| [16/14: Stop the detached sleeper when its test fails early](16-retro-findings-checks-and-design-rounds/issues/14-stop-the-detached-sleeper-when-its-test-fails.md)                      | needs-triage |
| [16/15: Guard subshells and env prefixes in the branch guard](16-retro-findings-checks-and-design-rounds/issues/15-guard-subshells-and-env-prefixes.md)                                  | needs-triage |
| [16/16: Keep the dev indicator hidden after a click navigates](16-retro-findings-checks-and-design-rounds/issues/16-keep-the-dev-indicator-hidden-after-a-click-navigates.md)            | needs-triage |
| [16/17: Validate recipe values like command-line flags](16-retro-findings-checks-and-design-rounds/issues/17-validate-recipe-values-like-flags.md)                                       | needs-triage |
| [25/07: Find Windows processes by working folder in worktree:clean](25-agent-session-reliability/issues/07-find-windows-processes-by-working-folder.md)                                  | needs-triage |
| [25/08: Record the remaining hook input in an interactive session](25-agent-session-reliability/issues/08-record-hook-input-interactively.md)                                            | needs-triage |
| [25/09: Reset alert mode only for the chat that turned it on](25-agent-session-reliability/issues/09-reset-alert-mode-only-for-the-chat-that-turned-it-on.md)                            | needs-triage |
| [17/04: Demo-only branch in the real app's Artist image path](17-demo-cover-art-and-demo-page/issues/04-demo-branch-in-the-artist-image-path.md)                                         | needs-triage |
| [17/05: Demo artwork downloads share one temp name and refetch missing covers](17-demo-cover-art-and-demo-page/issues/05-demo-artwork-temp-files-and-missing-covers.md)                  | needs-triage |
| [17/06: No size cap on downloaded demo covers](17-demo-cover-art-and-demo-page/issues/06-cap-demo-artwork-download-size.md)                                                              | needs-triage |
| [17/07: Mock Album search misparses escaped parentheses](17-demo-cover-art-and-demo-page/issues/07-mock-search-escaped-parentheses.md)                                                   | needs-triage |
| [17/08: Demo page test locators and "shared components" wording](17-demo-cover-art-and-demo-page/issues/08-demo-page-test-locators-and-spec-wording.md)                                  | needs-triage |
| [17/09: Artist images under CC0 or in the public domain are refused](17-demo-cover-art-and-demo-page/issues/09-accept-public-domain-artist-images.md)                                    | needs-triage |
| [18/10: Unit test the Button press guard](18-shared-components-and-buttons/issues/10-unit-test-the-button-press-guard.md)                                                                | needs-triage |
| [18/12: Lint the remaining raw button forms](18-shared-components-and-buttons/issues/12-lint-the-remaining-raw-button-forms.md)                                                          | needs-triage |
| [18/13: Decide on the duplicate phone Release actions](18-shared-components-and-buttons/issues/13-decide-on-the-duplicate-phone-release-actions.md)                                      | needs-triage |
| [18/14: Give Button a wrapping option for the pasted overrides](18-shared-components-and-buttons/issues/14-give-button-a-wrapping-option.md)                                             | needs-triage |
| [19/05: Store Release covers on the server](19-external-image-caching/issues/05-store-release-covers-on-the-server.md)                                                                   | needs-triage |
| [19/06: Retry an Artist portrait that failed to load](19-external-image-caching/issues/06-retry-a-portrait-that-failed-to-load.md)                                                       | needs-triage |
| [25/11: Retry worktree removal on EPERM](25-agent-session-reliability/issues/11-retry-worktree-removal-on-eperm.md)                                                                      | needs-triage |
