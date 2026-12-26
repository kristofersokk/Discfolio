# 04: Report CI results to agents

**Type:** implementation

**What to build:** The agent that landed an epic learns whether CI passed, and why not, without the user's help. Four pushes failed unnoticed on 2026-12-26, and the log could be read only when signed in. See the [spec](../spec.md).

**Blocked by:** None

**Status:** ready-for-agent

- [ ] In GitHub Actions, `npm run check` prints an `::error` annotation for each failing test, or for the check when it has no tests, up to 10. Outside GitHub Actions its output is unchanged.
- [ ] `npm run ci:status` waits for the run of the commit at `origin/main` and prints its result, its link and the annotations of a failed run. It exits with an error when the run failed, was not found or did not finish in time.
- [ ] It uses the public GitHub API without credentials, stays under the limit of 60 requests an hour, and says so when that limit is reached.
- [ ] [Landing an epic](../../../conventions/coordinator.md#landing-an-epic) says to run it after the user has pushed, and to report a failure with its cause.
- [ ] The Answer says that annotations on a real failed run are still to be seen.
