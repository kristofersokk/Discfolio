# 06: Reach more states with npm run shot

**Type:** implementation

**What to build:** `npm run shot` takes pictures of states that need a failed request, another API answer or a key press, and accepts a path as `--url` in Git Bash. See the [spec](../spec.md).

**Blocked by:** None

**Status:** resolved

- [x] An option makes requests that match a pattern fail, for images as well as API calls.
- [x] An option answers requests that match a pattern with a given status and a body from a file.
- [x] An option presses a key, and keys and `--click` run in the order given.
- [x] The options work in recipes, as the others do.
- [x] `--url /albums/…` works in Git Bash without `MSYS_NO_PATHCONV=1`, and [Development](../../../development.md) no longer asks for it.
- [x] The usage text and [Development](../../../development.md) describe the options.

## Answer

`npm run shot` has four new options, each repeatable and allowed in recipes:

- `--fail <url-pattern>` makes the matching requests fail, images included.
- `--answer "<url-pattern> <status> [<file>]"` answers them with the status and the file's content. The file can be left out, such as for a 404. If several patterns match, `--answer` goes before `--fail` and `--fail` before `--hold`. As with `--hold`, a pattern that nothing matches fails the shot.
- `--press <key>` presses a key.
- `--hover <css>` points at an element and stays there for the picture. The ticket did not ask for it; it is the tooltip that a prototype of epic 41 needed a script for. `shot` then waits for the `--selector` matches, because tooltips open after a moment.

`--click`, `--press` and `--hover` run in the order given. A recipe lists them under `steps`, such as `[{ "click": "text=Edit" }, { "press": "Escape" }]`, and failures and answers under `fails` and `answers`. `clicks` still works for a recipe that only clicks.

A `--url` that Git Bash made into a Windows path is turned back: `shot` looks for the folder in it that has Git Bash's `msys-2.0.dll` and takes what follows. Any other Windows path is refused with an explanation.

Tried on the demo from Git Bash without `MSYS_NO_PATHCONV`: a tooltip in the gallery, an Album answered with a 503, the Library's failed request, failed covers, and a menu item reached with ArrowDown.

Not covered: changing requests only after the page has loaded, which is [11](./11-change-requests-only-after-the-page-has-loaded.md). [10](./10-list-processes-with-curly-quotes-on-windows.md) is an older error that stopped test runs meanwhile.

Tests seen failing first:

- `shot-args.test.ts`: the four new tests and three changed ones failed, the changed ones because `steps` was `undefined`.
- `shot-browser.app.test.ts`: the two new tests failed with `Unknown option --answer` and `Unknown option --press`.

No test or assertion was removed or weakened. Four assertions in `shot-args.test.ts` read `steps` instead of `clicks`, with the same values. The Git Bash test is skipped on Linux.
