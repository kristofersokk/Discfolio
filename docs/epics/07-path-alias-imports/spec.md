# 07: Path-alias imports

Status: ready-for-agent

## Problem Statement

Source and test files import each other with parent-relative paths such as
`../../library/store.ts`. There are about 300 of them. They are hard to read,
break when files move, and differ from the `@/` path alias that the
conventions already prefer. Nothing enforces the convention, so new
parent-relative imports keep appearing.

## Solution

Make parent-relative imports a lint error in application code and tests, and
replace every existing one with the `@/` alias. Imports from the same
directory stay allowed. Scripts run directly by Node.js are exempt, because
Node.js cannot resolve the alias there.

## User Stories

1. As a maintainer, I want `npm run lint` to fail on a `../` import in application code, so that the path-alias convention is enforced rather than remembered.
2. As a maintainer, I want `npm run lint` to fail on a `../` import in tests, so that tests follow the same convention as application code.
3. As a maintainer, I want the lint failure to name the `@/` alias as the fix, so that I know what to write instead.
4. As a maintainer, I want same-directory `./` imports to stay allowed, so that tightly related files next to each other stay simple to import.
5. As a maintainer, I want scripts run directly by Node.js exempt, so that scripts that cannot resolve the alias keep working.
6. As a maintainer, I want every existing parent-relative import replaced with the alias, so that the lint check passes from the start.
7. As a maintainer, I want dynamic imports in tests converted to the alias too, so that tests do not keep parent-relative paths the lint rule cannot see.
8. As a maintainer, I want the change to leave behaviour untouched, so that the whole suite and the build pass unchanged.
9. As a contributor, I want the conventions to say parent-relative imports are an error, so that the documented rule matches the tooling.

## Implementation Decisions

- Use Oxlint's restricted-imports rule in the checked-in Oxlint configuration,
  at error level, with a pattern that matches any import path starting with or
  containing `../`. The message names the `@/` alias.
- Apply the rule to application code and tests. Exempt the scripts directory
  through a configuration override. Migrations currently have no
  parent-relative imports and are covered by the rule.
- Same-directory `./` imports remain allowed.
- Tests load source modules with dynamic `import()` after registering the
  TypeScript loader. Convert those paths to `@/` as well; the test runner
  already registers a path-alias resolver. If the lint rule does not check
  dynamic imports, these are converted by hand and the gap is noted in the
  conventions rather than worked around with a custom rule.
- Update the TypeScript section of the conventions: parent-relative imports
  are a lint error outside scripts, rather than something to avoid.

## Testing Decisions

- The seam is `npm run lint` itself. Verify once, by hand, that a temporary
  `../` import in application code and in a test makes it fail, and that a
  `./` import and a `../` import in a script do not. No permanent test is
  added for lint configuration.
- `npm run typecheck`, `npm test`, `npm run build` and
  `npm run test:standalone` must pass unchanged, which shows the rewritten
  imports still resolve in every environment: Next.js, the Node.js test
  runner, and the standalone server.

## Out of Scope

- Changing same-directory imports.
- Making scripts resolve the alias.
- Reorganising modules or renaming files.

## Further Notes

This spec has no dependencies and is the first of the specs from the same
discussion, because it touches nearly every file. Landing it first avoids
conflicts with the later specs.
