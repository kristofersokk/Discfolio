# 12: Lint the remaining raw button forms

**Type:** implementation

**What to build:** `discfolio/no-raw-buttons` still passes a few ways to build a button by hand outside `src/components/`, found in the epic 18 review (M3): a button class held in a variable (`const cls = 'button'; <a className={cls}>`), a spread (`<a {...{ className: 'button' }}>`), an element with `role='button'`, and `<input type='submit'>` or `<input type='button'>`. Decide which are worth catching (identifiers need scope tracking) and add those to the rule with fixtures.

**Blocked by:** 08

**Status:** needs-triage

- [ ] Each chosen form fails lint outside `src/components/` and has a fixture in `tests/no-raw-buttons-lint.test.ts`.
