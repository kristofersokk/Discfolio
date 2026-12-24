# 05: Revisit the schema generator workarounds

**Type:** follow-up

Found while building [01](./01-generate-zod-schemas-from-musicbrainz-openapi.md).
`@hey-api/openapi-ts` 0.99.0 needs two workarounds:

- It imports `typescript` for the compiler API, which TypeScript 7 does not
  ship. `scripts/generate-musicbrainz-schemas.mjs` redirects that import to
  the `@typescript/typescript6` dev dependency with a resolve hook.
- Its dependencies pulled in cross-spawn 7.0.6, js-yaml 4.2.0 and semver
  7.8.4, which have audit advisories. `overrides` under
  `@hey-api/openapi-ts` in `package.json` pin fixed versions. They are dev
  dependencies, run only on committed files.

**Blocked by:** None.

**Status:** wontfix

- [ ] When a release of `@hey-api/openapi-ts` supports TypeScript 7 or has
      fixed dependencies, upgrade it, drop the workaround that is no longer
      needed, and regenerate the schemas.

## Answer

Won't fix for now: `@hey-api/openapi-ts` has no release after 0.99.0 (checked 2026-12-25). Drop the workarounds at the next upgrade; the script and `package.json` comments explain them.
