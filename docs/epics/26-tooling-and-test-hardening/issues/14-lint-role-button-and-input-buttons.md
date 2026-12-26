# 14: Lint role="button" and input buttons

**Type:** implementation

**What to build:** The decision for [18/12](../../18-shared-components-and-buttons/issues/12-lint-the-remaining-raw-button-forms.md). `discfolio/no-raw-buttons` also fails an element with `role='button'` and `<input type='submit'>` or `<input type='button'>` outside `src/components/`. A button class held in a variable and a spread are not caught: they need scope tracking and have not been seen in the code.

**Blocked by:** None

**Status:** ready-for-agent

- [ ] Each of the three forms fails lint outside `src/components/` and has a fixture in `tests/no-raw-buttons-lint.test.ts`.
