# 07: Path-alias imports — issue map

## Decisions-so-far

- The [spec](./spec.md) defines the scope.
- One ticket: the import rewrite is mechanical and fits one context, and the
  lint rule cannot land green without it.
- [01](./issues/01-enforce-path-alias-imports.md#answer): Oxlint's
  `no-restricted-imports` rule bans `../` everywhere except `scripts/` and
  also checks dynamic `import()`. Tests import migrations, which sit outside
  `src/`, so a second alias, `@migrations/*`, covers them. It sits outside
  the `@/` namespace so it cannot shadow a future `src/migrations/`.

## Issue order

| Ticket                                                                                                                  | Blocked by | Status       |
| ----------------------------------------------------------------------------------------------------------------------- | ---------- | ------------ |
| [01: Enforce path-alias imports](./issues/01-enforce-path-alias-imports.md)                                             | None       | resolved     |
| [02: Triage the failing artwork transition browser test](./issues/02-triage-failing-artwork-transition-browser-test.md) | None       | needs-triage |
| [03: Triage `npm ci` failing on Windows without a C++ toolchain](./issues/03-triage-npm-ci-native-build-on-windows.md)  | None       | needs-triage |
