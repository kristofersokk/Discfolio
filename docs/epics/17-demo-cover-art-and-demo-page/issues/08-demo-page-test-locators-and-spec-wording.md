# 08: Demo page test locators and "shared components" wording

**Type:** follow-up

Found in the epic review (finding 9).

- `tests/demo-page-browser.test.ts` finds cards with
  `page.locator('main li:has(a)')` and descriptions with `card.locator('p')`.
  The conventions (Testing) ask browser tests to find elements by role,
  accessible name or a `data-slot` hook, never by markup order inside a
  component.
- The spec and ticket 03 say the page uses "existing shared components
  (cards …)", but no shared card exists (`src/components/ui` has only button,
  skeleton and spinner); `DemoCard` and `DemoSection` are local to the page,
  which the "molecule stays next to its view" rule allows.

**Blocked by:** None.

**Status:** resolved

- [ ] Add `data-slot='demo-card'` / `data-slot='demo-card-description'` (or
      use `getByRole('listitem')` per region) in the test.
- [ ] Reword the spec or ticket 03's Answer to say the cards are local to the
      page.

## Comments

- 2026-12-26: Decided in the follow-up triage; replaced by [26/13](../../26-tooling-and-test-hardening/issues/13-demo-page-test-locators-and-card-wording.md). Resolved at triage.
