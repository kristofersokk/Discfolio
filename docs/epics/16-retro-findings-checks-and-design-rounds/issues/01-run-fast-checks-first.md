# 01: Run fast checks first

**Type:** implementation

**What to build:** `scripts/check.mjs` runs status:check, format:check, lint and typecheck first, and skips test, build and test:standalone when one of them fails, saying which were skipped.

**Blocked by:** None

**Status:** resolved

- [x] A failing fast check skips the slow checks and names them.
- [x] `npm run check -- test` still runs only the named checks.
- [x] Tested as a module.

## Answer

- `scripts/check-runner.mjs` plans a full run (status:check, format:check, lint, typecheck and windowshide:check first, then test, build, test:standalone) and skips the slow checks when a fast one fails. `scripts/check.mjs` prints one `skip` line naming them and reports the count in its summary.
- Named checks (`npm run check -- test`) run exactly as listed, with no skipping.
- Tested as a module in `tests/check-runner.test.ts` with a fake runner.
