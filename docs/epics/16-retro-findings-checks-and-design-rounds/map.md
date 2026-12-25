# 16: Retro findings: checks, guardrails and design rounds — issue map

## Decisions-so-far

- The [spec](./spec.md) defines the scope.
- The tickets touch separate files and can run in any order; 05 and 06 are docs only.
- 05 and 06: design-round rules added to `docs/conventions.md`; see their Answers.
- 01 and 02: `scripts/check-runner.mjs` orders the checks and skips slow ones after a fast failure; `scripts/windowshide-check.mjs` is the windowsHide check (also resolves 14/05); see their Answers.
- 03 and 08: `scripts/branch-guard.mjs` is the PreToolUse hook guarding the main folder's branch; `scripts/demo-cleanup.mjs` removes old `discfolio-demo-*` temp folders on `npm run demo`; see their Answers.
- 04 and 11: the `releases-loading` flake was cover skeletons counted by a "no skeletons" check; the picker test now holds the covers. Release detail chip icons carry `data-slot='release-detail-icon'` (also resolves 14/06); see their Answers.
- 07, 09 and 10: `npm run shot` takes `--recipe` (`scripts/shot-recipes/`, `collection-dialog`) and hides the Next.js dev indicator in the shot browser; `scripts/start-detached.mjs` starts the demo without sharing output pipes, which fixes the hang; see their Answers.

## Issue order

| Ticket                                                                                                              | Blocked by | Status       |
| ------------------------------------------------------------------------------------------------------------------- | ---------- | ------------ |
| [01: Run fast checks first](./issues/01-run-fast-checks-first.md)                                                   | None       | resolved     |
| [02: Check windowsHide on spawns](./issues/02-check-windowshide-on-spawns.md)                                       | None       | resolved     |
| [03: Guard the main folder branch](./issues/03-guard-the-main-folder-branch.md)                                     | None       | resolved     |
| [04: Fix the flaky releases-loading test](./issues/04-fix-the-flaky-releases-loading-test.md)                       | None       | resolved     |
| [05: Keep shared components in design rounds](./issues/05-keep-shared-components-in-design-rounds.md)               | None       | resolved     |
| [06: Hand long design rounds to a fresh agent](./issues/06-hand-long-design-rounds-to-a-fresh-agent.md)             | None       | resolved     |
| [07: Named screenshot recipes](./issues/07-named-screenshot-recipes.md)                                             | None       | resolved     |
| [08: Remove old demo temp folders](./issues/08-remove-old-demo-temp-folders.md)                                     | None       | resolved     |
| [09: Return from the shot command when it starts the demo](./issues/09-return-from-shot-when-it-starts-the-demo.md) | None       | resolved     |
| [10: Hide the Next.js dev indicator in screenshots](./issues/10-hide-the-dev-indicator-in-screenshots.md)           | None       | resolved     |
| [11: Select chip icons without the svg tag](./issues/11-select-chip-icons-without-the-svg-tag.md)                   | None       | resolved     |
| [12: Scope page-wide skeleton counts in browser tests](./issues/12-scope-page-wide-skeleton-counts.md)              | None       | needs-triage |
| [13: Fail fast when the demo exits before it is ready](./issues/13-fail-fast-when-the-demo-exits-before-ready.md)   | None       | needs-triage |
