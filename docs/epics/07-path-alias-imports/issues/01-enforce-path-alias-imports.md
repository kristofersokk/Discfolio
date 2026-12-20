# 01: Enforce path-alias imports

**Type:** implementation

**What to build:** Every parent-relative import in application code, migrations and tests uses the `@/` alias, and `npm run lint` fails on any new `../` import outside scripts, with a message that names the alias. The conversion and the rule land together, because neither leaves the checks green on its own.

**Blocked by:** None (can start immediately).

**Status:** resolved

- [x] Replace every static `../` import in application code and migrations with `@/`; same-directory `./` imports stay.
- [x] Replace every `../` import in tests with `@/`, including dynamic `import()` paths loaded after the TypeScript loader is registered.
- [x] Add Oxlint's restricted-imports rule at error level to the checked-in configuration, matching any path that starts with or contains `../`, with a message naming `@/`.
- [x] Exempt the scripts directory through a configuration override.
- [x] Verify by hand, and note in the Answer: a temporary `../` import in application code and in a test fails lint; a `./` import and a `../` import in a script do not; and whether the rule checks dynamic imports.
- [x] Update the TypeScript section of the conventions: parent-relative imports are a lint error outside scripts. If dynamic imports are not checked, say so there.
- [x] `npm run lint`, `npm run format:check`, `npm run typecheck`, `npm test`, `npm run build` and `npm run test:standalone` pass. **Exception:** `npm test` passed 138 of 139; the one failure also failed on `main` and is now fixed in [02](./02-triage-failing-artwork-transition-browser-test.md).

## Answer

- Converted 300 parent-relative imports in 82 files to the alias, with
  `.ts` and `.tsx` extensions dropped: 201 in application code and tests that
  point into `src/`, and 99 in tests that point at `migrations/`. Migrations
  had none. Same-directory `./` imports are unchanged. The four remaining
  `../` strings in tests are not imports: three are script paths passed to
  `new URL()` or `join()`, and one is a test argument.
- `@/*` reaches only `src/`, but seven tests import migration classes from
  `migrations/`. To convert those without moving files, `tsconfig.json` gains
  `@migrations/*` → `./migrations/*`, and
  `tests/setup/resolve-path-alias.mjs` resolves both prefixes, reading them
  from `tsconfig.json`. The alias sits outside the `@/` namespace so it
  cannot shadow a future `src/migrations/`. Application code does not import
  migrations, so Next.js is unaffected.
- `.oxlintrc.json` sets `no-restricted-imports` to `error` with the pattern
  regex `(^|/)\.\./` and the message "Use the `@/` path alias instead of a
  parent-relative `../` import." An override turns the rule off for
  `scripts/**`.
- Manual verification with temporary files, removed afterwards: lint failed
  on a `../` import in `src/app/`, on a `../` import in a test, on
  `export * from '../…'` and on a dynamic `import('../…')`. A `./` import in
  `src/app/` and a `../` import in a script passed.
- **Dynamic imports are checked.** Oxlint reports `import('../…')` with a
  string literal. Before the conversion it flagged the dynamic imports in the
  tests as well, such as `tests/artist-image-view.test.ts:8:34`. It cannot see
  paths built at runtime. The conventions say so.
- Checks: `npm run lint`, `npm run format:check`, `npm run typecheck`,
  `npm run build` and `npm run test:standalone` pass. `npm test` passes
  138 of 139 tests. The one failure, "the clicked Album artwork participates
  in navigation to its detail" in `tests/artwork-transition-browser.test.ts`,
  also fails on the unchanged base, so this ticket did not cause it. It is
  recorded in
  [02](./02-triage-failing-artwork-transition-browser-test.md).
- `npm ci` failed on Windows while building `better-sqlite3`, so the worktree
  was installed with `npm ci --ignore-scripts` followed by esbuild's install
  script. That is recorded in
  [03](./03-triage-npm-ci-native-build-on-windows.md).
- Docs: the TypeScript section of `docs/conventions.md` now says
  parent-relative imports are a lint error outside `scripts/`, names both
  aliases and states what the rule covers. `docs/development.md` now refers
  to the test setup's path aliases.
