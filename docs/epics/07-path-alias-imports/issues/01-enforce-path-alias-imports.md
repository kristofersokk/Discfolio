# 01: Enforce path-alias imports

**Type:** implementation

**What to build:** Every parent-relative import in application code, migrations and tests uses the `@/` alias, and `npm run lint` fails on any new `../` import outside scripts, with a message that names the alias. The conversion and the rule land together, because neither leaves the checks green on its own.

**Blocked by:** None (can start immediately).

**Status:** ready-for-agent

- [ ] Replace every static `../` import in application code and migrations with `@/`; same-directory `./` imports stay.
- [ ] Replace every `../` import in tests with `@/`, including dynamic `import()` paths loaded after the TypeScript loader is registered.
- [ ] Add Oxlint's restricted-imports rule at error level to the checked-in configuration, matching any path that starts with or contains `../`, with a message naming `@/`.
- [ ] Exempt the scripts directory through a configuration override.
- [ ] Verify by hand, and note in the Answer: a temporary `../` import in application code and in a test fails lint; a `./` import and a `../` import in a script do not; and whether the rule checks dynamic imports.
- [ ] Update the TypeScript section of the conventions: parent-relative imports are a lint error outside scripts. If dynamic imports are not checked, say so there.
- [ ] `npm run lint`, `npm run format:check`, `npm run typecheck`, `npm test`, `npm run build` and `npm run test:standalone` pass.
