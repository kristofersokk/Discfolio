# 01: Integrate shadcn/ui with Base UI

**What to build:** Establish a reusable styled component foundation that fits Discfolio's warm, dark visual identity, and demonstrate it with an existing working control.

**Blocked by:** None (can start immediately).

**Status:** resolved

- [x] Integrate shadcn/ui using Base UI primitives, maintained local component source, and the existing Tailwind setup. Inspect and selectively reuse the stash named `UI research and shadcn integration before spec`; do not blindly restore it or overwrite existing research or user changes.
- [x] Map semantic theme tokens to the existing palette, keeping brand emphasis distinct from accent and muted surfaces, without regressing existing styling or states.
- [x] Use a new component in an existing user-facing interaction; preserve its behavior, keyboard operation, and accessible name.
- [x] Verify the integration using applicable browser tests, lint, formatting, type-check, tests, and production build checks. Document the integration where directly useful to maintainers.

## Answer

Added shadcn/ui configuration and a maintained Base UI Button component with
shared class merging and warm-dark semantic theme tokens. Reused the component
for Search while preserving its name, disabled state, keyboard submission, and
brand styling. Updated the maintainer README.

Verification passed: `npm test`, `npm run build`, `npm run lint`,
`npm run typecheck`, and `npm run format:check`.
