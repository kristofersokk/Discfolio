# 06: Validate recipe values like command-line flags

**Type:** implementation

**What to build:** The fix for [16/17](../../16-retro-findings-checks-and-design-rounds/issues/17-validate-recipe-values-like-flags.md). `parseShotArgs` in `scripts/shot.mjs` copies a recipe's `widths`, `height` and `timeout` without the checks the `--widths`, `--height` and `--timeout` flags get. Run recipe values through the same validation as the flags.

**Blocked by:** 05

**Status:** ready-for-agent

- [ ] A recipe with an invalid width, height or timeout fails with the same message as the matching flag.
