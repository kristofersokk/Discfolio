# 30: Retro findings: claims on main, check hook and term placement — issue map

## Decisions-so-far

- The [spec](./spec.md) defines the scope.
- The tickets are independent and can run in any order.
- 04 to 06 were added on 2026-12-26 from the retro of epic 28.
- [01](./issues/01-commit-epic-claims-to-main.md): `status:check` reads the epic map
  from `main` and names each integration branch whose epic is not claimed
  there.
- [02](./issues/02-block-a-foreground-full-check.md): `scripts/full-check-guard.mjs`
  denies a full check that is not a background call, reading the command with
  the branch guard's `segments`.
- [03](./issues/03-say-where-development-terms-go.md): development terms belong
  in the conventions; the glossary and domain docs say so.
- [06](./issues/06-compare-paths-in-one-spelling-in-tests.md): tests compare
  paths through `realpathSync.native`, as the testing rules in Code say.
- [05](./issues/05-guard-test-names-outside-tests.md): `apptest:check` matches
  Node's default test pattern with `path.matchesGlob` against the tracked
  files outside `tests/`.
- [04](./issues/04-run-the-fast-checks-on-commit-and-in-ci.md):
  `.githooks/pre-commit` runs the quick check; `npm ci` sets the relative
  `core.hooksPath`, so checkouts without the folder have no hook.

## Issue order

| Ticket                                                                                                           | Blocked by | Status       |
| ---------------------------------------------------------------------------------------------------------------- | ---------- | ------------ |
| [01: Commit epic claims to main and check for missed ones](./issues/01-commit-epic-claims-to-main.md)            | None       | resolved     |
| [02: Block a foreground full check](./issues/02-block-a-foreground-full-check.md)                                | None       | resolved     |
| [03: Say where development terms are defined](./issues/03-say-where-development-terms-go.md)                     | None       | resolved     |
| [04: Run the fast checks on commit and in CI](./issues/04-run-the-fast-checks-on-commit-and-in-ci.md)            | None       | resolved     |
| [05: Guard test names outside tests](./issues/05-guard-test-names-outside-tests.md)                              | None       | resolved     |
| [06: Compare paths in one spelling in tests](./issues/06-compare-paths-in-one-spelling-in-tests.md)              | None       | resolved     |
| [07: Check merge commits, rebases and cherry-picks](./issues/07-check-merge-commits-rebases-and-cherry-picks.md) | None       | needs-triage |
