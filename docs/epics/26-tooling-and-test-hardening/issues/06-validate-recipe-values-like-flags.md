# 06: Validate recipe values like command-line flags

**Type:** implementation

**What to build:** The fix for [16/17](../../16-retro-findings-checks-and-design-rounds/issues/17-validate-recipe-values-like-flags.md). `parseShotArgs` in `scripts/shot.mjs` copies a recipe's `widths`, `height` and `timeout` without the checks the `--widths`, `--height` and `--timeout` flags get. Run recipe values through the same validation as the flags.

**Blocked by:** 05

**Status:** resolved

- [x] A recipe with an invalid width, height or timeout fails with the same message as the matching flag.

## Answer

`parseShotArgs` has one check each for `widths`, `height` and `timeout`. A flag passes it its text, and a recipe passes its value turned into text, so both fail with the same message. Numbers written as text in a recipe, such as `"height": "1400"`, are accepted and become numbers. A recipe value that a flag replaces is not checked.

Test seen failing first: `a recipe with a bad width, height or timeout fails like the matching flag` in `tests/shot-args.test.ts`. The first case, `widths: [800, 0]`, was accepted (`no error`) instead of failing with the message of `--widths`. The test stops at its first failure, so the other cases were not seen failing one by one.
