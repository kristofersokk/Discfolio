# 03: Refuse unexplained timed waits in app tests

**Type:** implementation

**What to build:** `npm run lint` fails on a timed wait in an app test unless a comment says why it is needed. Such waits hid four races that epics 28 and 29 had to find. The rule joins the project's Oxlint plugin and covers `waitForTimeout`, a promise that only waits on `setTimeout`, and the `node:timers/promises` form. The app tests' copied loops that wait for a server to start become one helper in `tests/support/`. See the [spec](../spec.md).

**Blocked by:** None

**Status:** ready-for-agent

- [ ] Each refused form fails lint in a `.app.test.ts` file, with a message that says to wait for the state or hold the response with a promise.
- [ ] A disable comment with a reason passes, and one without a reason fails.
- [ ] Every timed wait left in the app tests is replaced, or explained where it proves that nothing more happens.
- [ ] The app tests wait for their servers through one shared helper.
- [ ] The testing rules in the code conventions name the lint rule.
- [ ] Tested with fixtures, as `tests/no-raw-buttons-lint.test.ts` does.
