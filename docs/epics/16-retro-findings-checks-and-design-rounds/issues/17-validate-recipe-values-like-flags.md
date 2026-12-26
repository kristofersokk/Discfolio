# 17: Validate recipe values like command-line flags

**Type:** implementation

**What to build:** Found in the epic 16 review: `parseShotArgs` in `scripts/shot.mjs` copies a recipe's `widths`, `height` and `timeout` into the options without the checks the `--widths`, `--height` and `--timeout` flags get, so a recipe with `"widths": "390"` or a negative timeout fails later with an unclear error. Run recipe values through the same validation as the flags.

**Blocked by:** None

**Status:** resolved

- [ ] A recipe with an invalid width, height or timeout fails with the same message as the matching flag.

## Comments

- 2026-12-26: Decided in the follow-up triage; replaced by [26/06](../../26-tooling-and-test-hardening/issues/06-validate-recipe-values-like-flags.md). Resolved at triage.
