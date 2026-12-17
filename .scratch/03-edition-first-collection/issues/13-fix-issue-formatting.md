# 13: Fix Edition-first issue formatting

**Type:** maintenance

**Status:** resolved

The repository-wide `npm run format:check` reported formatting errors in the
Edition-first issue files 02–07 on the latest integration tip.

## Answer

Formatted issue files 02–07 with Oxfmt. The repository-wide
`npm run format:check` now passes.
