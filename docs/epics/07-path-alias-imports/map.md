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
- [02](./issues/02-triage-failing-artwork-transition-browser-test.md#answer):
  the failing browser test was a real app bug. React drops the shared
  artwork's `view-transition-name` when it is outside the viewport, and the
  Artist page restored its scroll too late. It now restores it in a layout
  effect, and the Album detail's Back link to an Artist page uses
  `scroll={false}`.
- [03](./issues/03-triage-npm-ci-native-build-on-windows.md#answer): `npm ci`
  on Windows needs Visual Studio 2022 Build Tools or newer with the C++
  workload; `docs/development.md` lists it.
- [04](./issues/04-triage-flaky-exact-release-browser-test.md#answer): the
  flake was the test environment. Tailwind watched `.scratch`, where browser
  tests keep their databases, so each database write rebuilt the page, and a
  reload during the rebuild never hydrated. `globals.css` now excludes
  `.scratch` with `@source not`.

## Issue order

| Ticket                                                                                                                                                | Blocked by | Status   |
| ----------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- | -------- |
| [01: Enforce path-alias imports](./issues/01-enforce-path-alias-imports.md)                                                                           | None       | resolved |
| [02: Fix the shared Album artwork transition when returning to a scrolled Artist page](./issues/02-triage-failing-artwork-transition-browser-test.md) | None       | resolved |
| [03: Triage `npm ci` failing on Windows without a C++ toolchain](./issues/03-triage-npm-ci-native-build-on-windows.md)                                | None       | resolved |
| [04: Triage the flaky Edition picker browser test](./issues/04-triage-flaky-exact-release-browser-test.md)                                            | None       | resolved |
