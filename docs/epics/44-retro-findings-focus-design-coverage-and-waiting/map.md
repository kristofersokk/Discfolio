# 44: Retro findings: focus, design coverage and waiting — issue map

## Decisions-so-far

- The [spec](./spec.md) defines the scope.
- The tickets do not depend on each other. 01, 03, 04 and 08 change docs only, so one agent can take them in a row.
- [01](./issues/01-finish-an-epic-without-asking-for-a-push.md): An epic is done when the local checks pass; agents check CI only when the user asks.
- [03](./issues/03-name-removed-assertions.md): An Answer names each removed or weakened assertion, and the reviewer looks for unnamed ones.
- [04](./issues/04-list-every-place-a-design-appears.md): A design ticket starts with a list of places, widths, sizes and longest text, which its sheets cover.
- [08](./issues/08-check-claims-about-outside-services.md): A claim about an outside service is checked against a real answer or marked as unverified.
- [07](./issues/07-add-follow-up-rows-when-an-epic-is-resolved.md): Resolving an epic or reopening its ticket adds missing follow-up rows, by syncing the epic map as `--sync` does.
- [02](./issues/02-keep-the-focus-on-a-pending-button.md): A pending `Button` has `aria-disabled` instead of `disabled` and keeps the focus; a "Load more" that goes away passes it to the first new result or the Retry
- [05](./issues/05-wait-for-a-check-with-one-command.md): `npm run check:wait` waits for the run of its worktree and exits with 0 passed, 1 failed, 2 not finished or 3 broken off
- [06](./issues/06-reach-more-states-with-npm-run-shot.md): `npm run shot` can fail or answer requests, press keys and hover (`--fail`, `--answer`, `--press`, `--hover`), and takes a path as `--url` in Git Bash
- [09](./issues/09-remove-what-a-stopped-linux-test-run-left.md): A Linux test run cleans up after a forced stop on Windows, and each run first removes what killed runs left, unless another run is going
- [10](./issues/10-list-processes-with-curly-quotes-on-windows.md): PowerShell writes the Windows process list as UTF-8, so curly quotes no longer break it; taken over from 41/01
- [11](./issues/11-change-requests-only-after-the-page-has-loaded.md): `npm run shot` takes `--changes-after <steps>`, so that `--hold`, `--fail` and `--answer` start only after that many steps; `0` is once the page has loaded
- [12](./issues/12-the-build-needs-google-fonts.md): Inter is served from the files Google served, in `src/app/fonts` with their license, through `next/font/local`; a build needs no internet, and the pages look as before
- [13](./issues/13-the-docker-image-has-no-font-license.md): The standalone output, and with it the Docker image, has the license text of Inter at `src/app/fonts/OFL.txt`, through `outputFileTracingIncludes`

## Issue order

| Ticket                                                                                                              | Blocked by | Status       |
| ------------------------------------------------------------------------------------------------------------------- | ---------- | ------------ |
| [01: Finish an epic without asking for a push](./issues/01-finish-an-epic-without-asking-for-a-push.md)             | None       | resolved     |
| [02: Keep the focus on a pending button](./issues/02-keep-the-focus-on-a-pending-button.md)                         | None       | resolved     |
| [03: Name removed assertions](./issues/03-name-removed-assertions.md)                                               | None       | resolved     |
| [04: List every place a design appears](./issues/04-list-every-place-a-design-appears.md)                           | None       | resolved     |
| [05: Wait for a check with one command](./issues/05-wait-for-a-check-with-one-command.md)                           | None       | resolved     |
| [06: Reach more states with npm run shot](./issues/06-reach-more-states-with-npm-run-shot.md)                       | None       | resolved     |
| [07: Add follow-up rows when an epic is resolved](./issues/07-add-follow-up-rows-when-an-epic-is-resolved.md)       | None       | resolved     |
| [08: Check claims about outside services](./issues/08-check-claims-about-outside-services.md)                       | None       | resolved     |
| [09: Remove what a stopped Linux test run left](./issues/09-remove-what-a-stopped-linux-test-run-left.md)           | None       | resolved     |
| [10: List processes with curly quotes on Windows](./issues/10-list-processes-with-curly-quotes-on-windows.md)       | None       | resolved     |
| [11: Change requests only after the page has loaded](./issues/11-change-requests-only-after-the-page-has-loaded.md) | None       | resolved     |
| [12: The build fails when Google Fonts cannot be reached](./issues/12-the-build-needs-google-fonts.md)              | None       | resolved     |
| [13: The Docker image has Inter without its license text](./issues/13-the-docker-image-has-no-font-license.md)      | None       | resolved     |
| [14: The standalone output has the whole project](./issues/14-the-standalone-output-has-the-whole-project.md)       | None       | needs-triage |
