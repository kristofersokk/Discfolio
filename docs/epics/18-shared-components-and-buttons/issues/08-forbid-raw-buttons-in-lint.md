# 08: Forbid raw buttons in lint

**Type:** implementation

**What to build:** Lint fails on a raw button element or a button class outside the shared components folders.

**Blocked by:** 05, 06, 07

**Status:** resolved

- [ ] The rule is tested against fixtures.
- [ ] `npm run check` passes with the rule on.

## Answer

- Oxlint JS plugin `scripts/lint/discfolio-plugin.mjs` (rule `discfolio/no-raw-buttons`, error in `.oxlintrc.json`) fails on a `<button>` element or a `button`, `secondary-button` or `toast-dismiss` class token in `className` (strings, template text, conditional and logical branches) in any file outside `src/components/`. Skeleton classes such as `release-row-skeleton-button` pass.
- `tests/no-raw-buttons-lint.test.ts` runs the real Oxlint CLI on temporary fixture files that should and should not fail. It replaces 07's `tests/no-raw-buttons.test.ts`, which is deleted; the rule covers everything it did.
- Review fix: the rule also fails on a button class inside a `cn`, `clsx`, `cva`, `cx` or `twMerge` call (arguments, array elements and clsx object keys), on an import of `@base-ui/react/button`, and on a Base UI `*.Trigger` or `*.Close` element without a `render` prop. That last check came from `tests/album-page-buttons.test.ts`, which is deleted. Identifiers, spreads, `role='button'` and `<input type='submit'>` are [12](./12-lint-the-remaining-raw-button-forms.md).
