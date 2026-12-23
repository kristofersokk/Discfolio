# 01: Run fast checks first

**Type:** implementation

**What to build:** `scripts/check.mjs` runs status:check, format:check, lint and typecheck first, and skips test, build and test:standalone when one of them fails, saying which were skipped.

**Blocked by:** None

**Status:** ready-for-agent

- [ ] A failing fast check skips the slow checks and names them.
- [ ] `npm run check -- test` still runs only the named checks.
- [ ] Tested as a module.
