# 14: Lint role="button" and input buttons

**Type:** implementation

**What to build:** The decision for [18/12](../../18-shared-components-and-buttons/issues/12-lint-the-remaining-raw-button-forms.md). `discfolio/no-raw-buttons` also fails an element with `role='button'` and `<input type='submit'>` or `<input type='button'>` outside `src/components/`. A button class held in a variable and a spread are not caught: they need scope tracking and have not been seen in the code.

**Blocked by:** None

**Status:** resolved

- [x] Each of the three forms fails lint outside `src/components/` and has a fixture in `tests/no-raw-buttons-lint.test.ts`.

## Answer

`discfolio/no-raw-buttons` now fails any element with `role="button"` and `<input>` with `type` `submit` or `button` outside `src/components/`, however JSX writes the value (string, braces, template literal, conditional branch). No existing code broke the new rule. A button class in a variable and a spread stay uncaught.

Seen failing in `tests/no-raw-buttons-lint.test.ts` without the rule change: "an element with role button fails outside the shared components" (lint passed `<div role='button'>`) and "a submit or button input fails outside the shared components" (lint passed `<input type='submit' />`).
