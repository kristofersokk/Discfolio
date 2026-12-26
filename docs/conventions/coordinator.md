# Conventions: coordinator

Read before running epics: claiming, giving tickets to subagents, merging and
design rounds. The hard rules for every session are in [Always](always.md),
the format of epics, tickets and maps in the
[issue tracker](../agents/issue-tracker.md), and the files of the other agents
in the [conventions index](../conventions.md).

These rules keep agent-driven work, such as
`/mattpocock-skills:implement-spec`, within usage limits without lowering
quality.

## Starting an epic

- Start a fresh conversation for each implementation run, which may cover
  several epics, and hand over through the epic docs instead of a long chat
  history.
- Claim an epic on `main` before making its integration branch: run
  `npm run status -- NN claimed` in the main folder and commit it there, so
  that `main`'s epic map shows every epic in progress.

## Several epics at a time

An agent asked to implement epics works on every ready one at the same time,
unless the user says otherwise.

- An epic starts only when every epic in its Blocked by column in the
  [epic map](../epics/map.md) is `resolved` on `main`. When a blocker looks
  over-cautious, ask the user instead of skipping it.
- Each epic has its own integration branch and worktrees, and at most one
  implementer subagent at a time.
- Run one full check at a time across all epics: its test step already runs
  several test files at once, and overlapping runs slow each other and cause
  false timeouts. Implementers cannot see each other, so until
  [31/03](../epics/31-retro-findings-hooks-maps-and-shells/issues/03-queue-overlapping-full-checks.md)
  queues the checks, arrange the turns in their prompts: tell every implementer
  that works beside another epic to report before its full check and wait, and
  resume one at a time when no other full check runs.
- Merge epics into `main` one by one. When `main` has moved since an epic's
  last full check, merge `main` into its integration branch and rerun the
  full check there before merging the epic.

## Subagents

- Point each subagent to the file of its role, which already holds its rules:
  [Implementer](implementer.md) for a ticket, a review fix or a prototype,
  [Reviewer](reviewer.md) for the epic's review. An implementer's prompt then
  needs only its worktree, its branch, the integration branch and the ticket,
  plus pointers to earlier commits that matter and anything true of this
  ticket alone.
- Within an epic, run implementer subagents one at a time. Start the next
  ticket when the previous one reports, unless the user asks for parallel
  tickets.
- Start a fresh subagent for each unrelated ticket, and give it pointers
  instead of reusing a long-running agent. Resume an existing agent only for
  quick follow-ups on the same work, such as another design round.
- Use a smaller model, such as Sonnet, for routine subagent work: prototype and
  screenshot rounds, small style changes, docs edits and resolving tickets.
  Keep the most capable model for hard bugs, data and derivation logic, and
  code review.

## Worktrees

- Epic and ticket work happens in worktrees, as [Always](always.md) requires.
  A PreToolUse hook (`scripts/branch-guard.mjs`) blocks `git checkout` and
  `git switch` that change the main folder's branch; file checkouts
  (`git checkout -- <path>`) and anything in a worktree are allowed.
- The coordinating agent keeps its working directory in the main folder and
  reaches worktrees with `git -C` and absolute paths, which it also gives to
  subagents.
- After each merge, run `npm run worktree:clean -- <name>` for the merged
  worktree (`.claude/worktrees/<name>`), so that none is left once the epic is
  merged. It stops processes whose command line or
  working folder is inside the worktree (never itself or its ancestors),
  removes the worktree (deleting the folder itself when `git worktree remove`
  fails with "Invalid argument", as it can on Windows), prunes it and deletes
  its branch when merged: an ancestor of `main` or of another local
  `integration/*` branch. A worktree with uncommitted or untracked files is
  kept and the files are named; `--discard` throws them away. On Windows a
  demo started with relative paths is not found yet (see 25/07).

## Design rounds

The rounds themselves are in
[User flows and visual clarity](ui.md#user-flows-and-visual-clarity).

- After about five rounds of one design round, start a fresh prototype agent
  and hand over the current variant, the shot command that shows it and the
  decisions so far, instead of resuming the long-running one.
- When a review fix changes what the user sees, such as layout, wording or
  an icon, run a design round with two options before the fix agent builds
  it. Fixes with one sensible answer, such as an accessible name or a missing
  focus style, stay with the fix agent.

## Review

Review code once per epic, not per ticket: when the epic's tickets are done,
one combined Standards and Spec [reviewer](reviewer.md) reviews the whole
epic, rather than two parallel ones. Before the epic is resolved, its findings
are fixed, or recorded as `needs-triage` issues when out of scope.

## Landing an epic

- A spec is implemented only when every check the CI workflow runs has been run
  locally and passes: `npm run format:check`, `npm run lint`,
  `npm run typecheck`, `npm test`, `npm run build`, and
  `npm run test:standalone`. The full check, `npm run check`, runs those six
  and the status, windowsHide and app-test checks. When to run it, and when an
  earlier run still counts, is in [Check levels](implementer.md#check-levels).
- `/mattpocock-skills:implement-spec` should merge completed spec work to `main`
  and clean up old branches and worktrees by default.

## Asking for a retro

Ask the user to run `/mattpocock-skills:retro` on the session, since only the
user can, at these points and at no others:

- after the last epic of an implementation run is merged into `main`,
  before the conversation is cleared;
- after a session with a surprise: a flaky or wrongly failing test, a
  wrong edit or merge, a long search for a file or fact, or an agent that
  went off course;
- after the first run of a new workflow, such as the first design round
  or the first parallel work.

What happens to its findings is in [Planner](planner.md#from-findings-to-tickets).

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
  flag lives in the shared git folder, so `npm run alerts -- on` in the main
  folder covers hooks run from a worktree, and any chat that starts or is
  cleared anywhere in the repository (a second window, a worktree session, a
  headless `claude -p` run) turns it off for every chat (see 25/09).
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
