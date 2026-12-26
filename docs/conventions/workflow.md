# Conventions: workflow

Read before running or planning an epic or ticket. The hard rules for every
session are in [Always](always.md); the other parts are listed in the
[conventions index](../conventions.md).

## Issue tracking

- Epics live in `docs/epics/<NN>-<feature-slug>/`, each with its spec, map,
  and issues. This is their home; do not create epics under `.scratch/`,
  which is gitignored and reserved for temporary local files such as test
  databases. See [ADR 0003](../adr/0003-epics-as-local-markdown.md).
- Number epic directories in creation order, starting at `01`, and keep their
  numbers stable. Number issues separately within each epic.
- The [epic map](../epics/map.md) lists every epic with its blockers and
  status, so that an agent can implement several specs, together where the blockers allow it.
  Keep it up to date in the same change that causes the update:
    - add a row when an epic is created;
    - update the status when a spec is claimed, resolved or re-triaged, keeping
      it the same as the spec's `Status:` line;
    - update the blockers when they change;
    - list open follow-up issues and remove them once they are resolved.
- Claim an epic on `main` before making its integration branch: run
  `npm run status -- NN claimed` in the main folder and commit it there, so
  that `main`'s epic map shows every epic in progress.
- Do not edit statuses by hand: `npm run status -- NN/MM <status>` (or
  `NN <status>`) writes a ticket or epic status to its file and its map,
  updates its open follow-up row (removing it once the ticket is `resolved` or
  `wontfix`), warns about a missing map row, and refuses unknown statuses. `npm run status:check`,
  part of `npm run check`, fails when a status differs between files, or when
  a local `integration/NN-*` branch exists for an epic that `main`'s map does
  not show as `claimed` or `resolved`.
- Start each commit subject with the work's number: `NN/MM: ` for work on
  ticket MM of epic NN, as in `12/04: Show owned Releases in their rows`, and
  `NN: ` for work on the epic as a whole, such as claiming or resolving it or
  its review. A merge commit takes the number of the branch it lands in.
  Commits that belong to no epic, such as tooling or convention changes, have
  no prefix.
- Every list of issues must have a map file linking its issues and recording
  their order, blockers, and status. Keep the map current as work progresses;
  follow the [issue tracker conventions](../agents/issue-tracker.md) for its
  location and workflow.
- When developing a new spec, identify lasting, reusable decisions and
  propose updates to the conventions. Record agreed working rules in the
  conventions part for when they are needed (see the
  [index](../conventions.md)), record hard-to-reverse decisions and their
  reasons as [ADRs](../adr/), and use the glossary or relevant documentation
  as appropriate. When a rule follows from an ADR, keep the rule and link the
  ADR for the reason. Do not turn conventions into a history of one-off
  feature details.
- Use `/mattpocock-skills:grill-with-docs` for discussion and convention
  updates only, not for writing a spec or implementing it. The user invokes
  `/mattpocock-skills:to-spec`, `/mattpocock-skills:to-tickets`, and
  `/mattpocock-skills:implement-spec` when wanted, or the project skills that
  chain them: `/plan-epic` (spec, then tickets), `/implement-epic`
  (implementation of planned epics) and `/deliver-epic` (all three).
- When any grilling session ends, such as `/mattpocock-skills:grill-with-docs`
  or `/mattpocock-skills:grilling`, follow the rule in [Always](always.md):
  do not write the epic, tell the user to run `/plan-epic` or
  `/deliver-epic`.
- Use `/mattpocock-skills:to-spec` to create a new spec in a new epic
  directory unless the user explicitly requests otherwise. Do not update an
  existing spec by default. When the agreed work covers unrelated concerns
  that do not belong in a single spec, `/mattpocock-skills:to-spec` may create
  several specs, each in its own epic directory, without asking first.
- `/mattpocock-skills:to-tickets` decides how to split or merge tickets and
  their blocking edges on its own judgement, and publishes them without asking
  for approval of the breakdown first. It still asks when a spec leaves a
  product decision open.
- `/mattpocock-skills:implement-spec` should merge completed spec work to `main`
  and clean up old branches and worktrees by default.
- A spec is implemented only when every check the CI workflow runs has been run
  locally and passes: `npm run format:check`, `npm run lint`,
  `npm run typecheck`, `npm test`, `npm run build`, and
  `npm run test:standalone`. The full check, `npm run check`, runs those six
  and the status, windowsHide and app-test checks; see
  [Check levels](#check-levels).

## Agent workflow and token use

These rules keep agent-driven work, such as
`/mattpocock-skills:implement-spec`, within usage limits without lowering
quality.

- Epic and ticket work happens in worktrees, as [Always](always.md) requires.
  Remove the worktrees once the epic is merged. A PreToolUse hook
  (`scripts/branch-guard.mjs`) blocks `git checkout` and `git switch` that
  change the main folder's branch; file checkouts (`git checkout -- <path>`)
  and anything in a worktree are allowed. Hooks read command text from both
  Git Bash and PowerShell; see [Agent shells](../development.md#agent-shells).
- The coordinating agent keeps its working directory in the main folder and
  reaches worktrees with `git -C` and absolute paths, which it also gives to
  subagents. The alert-mode flag lives in the shared git folder, so
  `npm run alerts -- on` in the main folder covers hooks run from a worktree.
- After each merge, the coordinating agent runs
  `npm run worktree:clean -- <name>` for the merged worktree
  (`.claude/worktrees/<name>`). It stops processes whose command line or
  working folder is inside the worktree (never itself or its ancestors),
  removes the worktree (deleting the folder itself when `git worktree remove`
  fails with "Invalid argument", as it can on Windows), prunes it and deletes
  its branch when merged: an ancestor of `main` or of another local
  `integration/*` branch. A worktree with uncommitted or untracked files is
  kept and the files are named; `--discard` throws them away. On Windows a
  demo started with relative paths is not found yet (see 25/07).
  Implementers stop every process they start (demo, dev server) before
  reporting.
- Within an epic, run implementer subagents one at a time. Start the next
  ticket when the previous one reports, unless the user asks for parallel
  tickets. Separate epics can run together; see
  [Several epics at a time](#several-epics-at-a-time).
- Start a fresh subagent for each unrelated ticket, and give it pointers to
  the spec, ticket and earlier commits instead of reusing a long-running
  agent. Resume an existing agent only for quick follow-ups on the same work,
  such as another design round.
- Use a smaller model, such as Sonnet, for routine subagent work: prototype and
  screenshot rounds, small style changes, docs edits and resolving tickets.
  Keep the most capable model for hard bugs, data and derivation logic, and
  code review.
- Keep command output short. Use `npm ci --silent` and quiet git options.
  During test-driven work, run only the test files being changed. When to run
  the checks is in [Check levels](#check-levels).
- In design rounds (see
  [User flows and visual clarity](ui.md#user-flows-and-visual-clarity)), the
  agent that takes the screenshots checks them; the coordinating agent views
  only the ones it presents.
- After about five rounds of one design round, the coordinating agent starts
  a fresh prototype agent and hands over the current variant, the shot
  command that shows it and the decisions so far, instead of resuming the
  long-running one.
- Review code once per epic, not per ticket: when the epic's tickets are
  done, one combined Standards and Spec reviewer reviews the whole epic,
  rather than two parallel ones.
  The reviewer also checks that every hook script is tested against recorded
  hook input (`tests/fixtures/hook-input/`) for every tool and event its
  settings entry matches, so a wrong field name fails a test.
  The reviewer also checks the built CSS for overrides of shared
  components' look, which only a design round the user approved may change.
- When a review fix changes what the user sees, such as layout, wording or
  an icon, the coordinating agent runs a design round with two options (see
  [User flows and visual clarity](ui.md#user-flows-and-visual-clarity))
  before the fix agent builds it. Fixes with one sensible answer, such as an
  accessible name or a missing focus style, stay with the fix agent.
- Start a fresh conversation for each implementation run, which may cover
  several epics, and hand over through the epic docs instead of a long chat
  history.
- Run `/mattpocock-skills:retro` on the session at these points, and at no
  others. The agent asks the user to run it, since only the user can:
    - after the last epic of an implementation run is merged into `main`,
      before the conversation is cleared;
    - after a session with a surprise: a flaky or wrongly failing test, a
      wrong edit or merge, a long search for a file or fact, or an agent that
      went off course;
    - after the first run of a new workflow, such as the first design round
      or the first parallel work.
- Approved retro findings become tickets in the
  [issue tracker](../agents/issue-tracker.md): one ticket per finding, or an
  epic when there are several, so every developer sees and tracks them.
  They are not kept in notes or agent memory.

### Check levels

Each level includes the one below it.

| Level  | Command                | Runs                                                                | When                                                                                                            |
| ------ | ---------------------- | ------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| quick  | `npm run check:quick`  | the fast checks: status, format, lint, types, windowsHide, app-test | while coding, as often as wanted, together with the test files being changed                                    |
| normal | `npm run check:normal` | quick, every test but the app tests, `build`, `test:standalone`     | once per ticket, after merging the integration branch into the ticket branch                                    |
| full   | `npm run check`        | quick, every test, `build`, `test:standalone`                       | once per epic, before merging into `main`; and after a merge that combines separate tickets that touched the UI |

- Commits run the quick level: a Git pre-commit hook (`.githooks/pre-commit`)
  runs `npm run check:quick` on the whole working tree, not only the staged
  files, and refuses the commit when it fails, or when dependencies are not
  installed. `npm ci` sets the hook up through `core.hooksPath`, which every
  worktree shares; a checkout without the folder has no hook. Do not skip it
  with `--no-verify`. Git does not run it for a merge commit without
  conflicts, a rebase or a cherry-pick.
- App tests are defined in [Testing](code.md#testing). A ticket that adds or
  changes one runs that file as well, because the normal level leaves it out.
- Fast-forwarding a branch to a checked commit needs no rerun. Within an epic,
  rerun the normal level when a merge combines separate tickets that did not
  touch the UI; for merging a moved `main`, see
  [Several epics at a time](#several-epics-at-a-time). Do not repeat passing
  runs for extra stability unless diagnosing a flaky test. After a small fix to
  a failing test, rerun only that test file, then the level that failed once.
- A failing fast check skips the slower ones. `npm run check -- lint test`
  runs only the named checks.
- Each check's output goes to `.scratch/check-logs/`. A run prints one line per
  check, and for a failure only the lines that explain it, such as the failing
  tests. Open a log only when those lines are not enough, and never read a
  passing check's log.
- For timings, read the two JSON files in `.scratch/check-logs/`, not the logs
  or their modification times. `summary.json` has each check's exit code and
  seconds from the last check run at any level. `test-timings.json` has each
  test file's seconds, slowest first, from the last test run; a normal run, or
  a run of only some test files, replaces it with just those.
- The slowest test file sets the time of a full check, since test files run
  [several at a time](../development.md#checks-and-production-runs). When a
  test fails only sometimes, look for a fixed wait in it, or for work left over
  from an earlier step, instead of lowering `DISCFOLIO_TEST_CONCURRENCY`.
- The normal level warns when it takes longer than 5 minutes. Look in
  `test-timings.json` for a slow file, such as an unmarked app test.

### Several epics at a time

An agent asked to implement epics works on every ready one at the same time,
unless the user says otherwise.

- An epic starts only when every epic in its Blocked by column in the
  [epic map](../epics/map.md) is `resolved` on `main`. When a blocker looks
  over-cautious, ask the user instead of skipping it.
- Each epic has its own integration branch and worktrees, and at most one
  implementer subagent at a time.
- Run one full check at a time across all epics: its test step already runs
  several test files at once, and overlapping runs slow each other and cause
  false timeouts.
- Merge epics into `main` one by one. When `main` has moved since an epic's
  last full check, merge `main` into its integration branch and rerun the
  full check there before merging the epic.

## Alert mode

The status-message headings and the rule to ask about alert mode at epic
start are in [Always](always.md).

- `scripts/attention-signal.mjs` runs as a Claude Code hook (see
  `.claude/settings.json`). While alert mode is on, a turn that ends with
  something under Needed from you, a permission prompt, or a question from the
  agent shows a signal that can be seen from across the room: on Windows a
  full-screen amber window with large text, closed by a click or a key; on
  macOS and Linux a desktop notification.
- Alert mode is off by default and is per repository, not per chat: the
  flag lives in the shared git folder, so any chat that starts or is cleared
  anywhere in the repository (a second window, a worktree session, a headless
  `claude -p` run) turns it off for every chat (see 25/09).
  `CLAUDE_ATTENTION_SIGNAL=off` blocks it entirely.
- Every run of the script, with alert mode on or off, appends one line
  (time, event, flag found, reason or none) to `alert-hook.log` in the shared
  git folder beside the flag, keeping at least the last 300 lines. That
  includes `npm run alerts -- on|off` (event `alerts`, `reason=turned on`),
  the SessionStart reset (`reason=reset source=startup|clear`), the
  `CLAUDE_ATTENTION_SIGNAL=off` opt-out (`reason=disabled-by-env`) and input
  that is not JSON (`reason=bad-input`). When an alert is missing, look there
  first: no line means the hook did not run; `flag=no` means alert mode was
  off, and the latest `alerts` or `reset` line says what turned it off.

## Node.js and dependencies

- Use the Node.js version specified by `package.json` and `.nvmrc`, and npm.
  Install from the committed lockfile with `npm ci`; commit lockfile changes
  when changing dependencies.
- Use ES modules and `node:` imports for Node.js built-ins. Keep Node-only
  modules and database access on the server, not in client components.
- Scripts that start child processes pass `windowsHide: true`, so that no
  console windows open on Windows, especially for detached background
  processes such as the demo started by `npm run shot`. `npm run windowshide:check`
  (part of `npm run check`) fails on a call in `scripts/` or `tests/` without it.
- Add dependencies only when they solve a real need; prefer existing platform
  and project tools where practical.
