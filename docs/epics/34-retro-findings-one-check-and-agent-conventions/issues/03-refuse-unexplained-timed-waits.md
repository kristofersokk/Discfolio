# 03: Refuse unexplained timed waits in app tests

**Type:** implementation

**What to build:** `npm run lint` fails on a timed wait in an app test unless a comment says why it is needed. Such waits hid four races that epics 28 and 29 had to find. The rule joins the project's Oxlint plugin and covers `waitForTimeout`, a promise that only waits on `setTimeout`, and the `node:timers/promises` form. The app tests' copied loops that wait for a server to start become one helper in `tests/support/`. See the [spec](../spec.md).

**Blocked by:** None

**Status:** resolved

- [x] Each refused form fails lint in a `.app.test.ts` file, with a message that says to wait for the state or hold the response with a promise.
- [x] A disable comment with a reason passes, and one without a reason fails.
- [x] Every timed wait left in the app tests is replaced, or explained where it proves that nothing more happens.
- [x] The app tests wait for their servers through one shared helper.
- [x] The testing rules in the code conventions name the lint rule.
- [x] Tested with fixtures, as `tests/no-raw-buttons-lint.test.ts` does.

## Answer

- `discfolio/no-timed-waits` in `scripts/lint/discfolio-plugin.mjs` refuses the three forms in `tests/**/*.app.test.ts`. A second rule, `discfolio/explained-timed-waits`, refuses a disable comment without a reason, because a disabled rule cannot report its own comment. One gap: a bare `/* oxlint-disable */` without rule names on the first line of a file hides every rule, this one too.
- Three timed waits remain, each with its reason: one in `browser.app.test.ts` proves that no second search follows, and two in `releases-list-browser.app.test.ts` prove that no cover is requested again.
- `waitForServer` (`tests/support/wait-for-server.ts`) is the one way to wait for a server. `heldRequests` (`held-requests.ts`) holds responses, and `readUntil` (`read-until.ts`) reads a state that Playwright's waits cannot express.
- The Releases list tests now fail when a Release never shows its cover; before, the wait ran out silently.

## Comments

- 2026-12-26, from the epic's review: `discfolio/no-timed-waits` also refuses a wait inside `void`, a type assertion or `.unref()`, and accepts a time limit that is a direct element of `Promise.race([...])`. `waitForServer` fails at once, with the status and the logs, when the server answers with a 5xx: it listens only once the app is ready, so no caller sees a brief one. Every caller now passes its logs.
