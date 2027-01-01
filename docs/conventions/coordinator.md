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
  that `main`'s epic map shows every epic in progress. Claim each epic in a
  commit of its own, `NN: Claim epic NN`.

## Several epics at a time

An agent asked to implement epics works on every ready one at the same time,
unless the user says otherwise.

- An epic starts only when every epic in its Blocked by column in the
  [epic map](../epics/map.md) is `resolved` on `main`. When a blocker looks
  over-cautious, ask the user instead of skipping it.
- Each epic has its own integration branch and worktrees, and at most one
  implementer subagent at a time.
- Full checks need no arranging between agents: they
  [queue by themselves](implementer.md#check-levels) across all worktrees.
- Merge epics into `main` one by one. When `main` has moved since an epic's
  last full check, merge `main` into its integration branch and rerun the
  full check there before merging the epic. Commits that change only
  `docs/ideas.md` do not count as a move.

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
- The exception is small docs tickets: one subagent takes all of an epic's
  small, unblocked [docs-only](implementer.md#check-levels) tickets, in a row on
  one branch. Each ticket keeps its own claim, commit and Answer, and the quick
  check runs once at the end.
- Use a smaller model, such as Sonnet, for routine subagent work: prototype and
  screenshot rounds, small style changes, docs edits and resolving tickets.
  Keep the most capable model for hard bugs, data and derivation logic, and
  code review.

## Worktrees

- Epic and ticket work happens in worktrees, as [Always](always.md) requires.
  A PreToolUse hook (`scripts/branch-guard.mjs`) blocks `git checkout` and
  `git switch` that change the main folder's branch; file checkouts
  (`git checkout -- <path>`) and anything in a worktree are allowed. It also
  refuses `git worktree add` and `git worktree move` of this repository to any
  place but `.claude/worktrees/<name>`, for subagents too, and a path that
  starts with a variable, which it cannot tell. Other repositories, such as a
  test's, are free.
- The coordinating agent keeps its shell in the main folder, since a bare `cd`
  in the Bash tool persists into the next call. It reaches worktrees with
  `git -C <path>` for git and `( cd <path> && … )` for other commands, and
  gives subagents absolute paths. The same hook refuses a command of the main
  session that would leave its shell in a worktree. It allows every command of
  a subagent and of a session started in a worktree, and one whose folder it
  cannot tell, such as `cd "$DIR"`.
- When a merge conflicts in a map file (`docs/epics/map.md` or an epic's
  `map.md`), remove the markers and keep the rows from both sides once each,
  whatever their status or column width. Then run `npm run status -- --sync`,
  which sets the statuses from the spec and ticket files, rebuilds the Open
  follow-ups table and formats the maps. Fix the rows its warnings name, such
  as a duplicate or a lost row, and run it again.
- Land a finished ticket from the main folder with
  `npm run ticket:land -- <worktree> --next <name> <branch>`, such as
  `npm run ticket:land -- 12-04 --next 12-05 ticket/12-05`. It fast-forwards
  the ticket's integration branch to the ticket's branch, whether or not a
  worktree has it checked out, runs `worktree:clean` on the worktree, and
  creates the next worktree and branch at the new tip; leave out `--next` when
  no ticket follows. The integration branch of `ticket/NN-MM` is the only
  `integration/NN-*`; for another branch name, or when there are several, add
  `--into <branch>`. It changes nothing when the ticket's branch has no
  commit of its own yet, when the worktree has uncommitted files or when the
  integration branch has moved on, in which case the ticket's branch merges it
  first. It also changes nothing when Git's log shows no commit made on the
  branch, although the integration branch lacks some of its commits: the branch
  was created from one that had them, or its log has expired. The message then
  gives the commands that land it by hand. A failed step stops the rest, and
  the message says how to finish.
- Create a worktree that only a reviewer uses without a branch, with
  `git worktree add --detach .claude/worktrees/<name> <integration branch>`:
  `worktree:clean` refuses a branch that never got a commit, but removes a
  worktree without a branch once its commit is in the integration branch.
- After any other merge, run `npm run worktree:clean -- <name>` for the merged
  worktree (`.claude/worktrees/<name>`), so that none is left once the epic is
  merged. It stops the demo in the worktree's `.scratch/demo.json` record and
  processes whose command line or working folder is inside the worktree (never
  itself or its ancestors), removes the worktree (deleting the folder itself
  when `git worktree remove` cannot, and retrying for 30 seconds while
  something holds it), prunes it and deletes
  its branch when merged: an ancestor of `main` or of another local
  `integration/*` branch. It stops and removes nothing, says why and fails
  for a worktree whose branch is not merged (or, without a branch, whose
  commit is not), one whose branch never had a commit of its own, because an
  agent may have just started in it, one with uncommitted or untracked files,
  and a folder that Git does not list and no earlier run left behind. After an
  unmerged branch, look at the merge first: it may have stopped on a conflict.
  `--discard` removes the worktree anyway, with the files Git ignores, and
  still keeps an unmerged branch. It deletes a merged one, and so also one that
  never had a commit of its own. When a hold outlasts the retries, it fails
  and names what may cause it; stop that and run the command again, which
  finishes the rest, branch included.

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

- A spec is implemented only when the full check, `npm run check`, passes
  locally. It runs everything CI does. When to run it, and when an earlier run
  still counts, is in [Check levels](implementer.md#check-levels).
- For an epic that changes what the user sees, run
  `npm run test:linux -- --changed` on the integration branch after that full
  check and before the merge into `main`. It runs the app tests the epic changed,
  browser tests included, [on Linux](../development.md#tests-on-linux-from-windows),
  whose fonts can break a layout that passes on Windows. Fix a failure before
  landing.
- `/mattpocock-skills:implement-spec` should merge completed spec work to `main`
  and clean up old branches and worktrees by default.
- When the epic changes `package-lock.json`, the merge into `main` is refused
  until `npm ci` has run in the main folder: ask the user to stop dev and demo
  there first (Windows cannot replace a loaded native module), run `npm ci`,
  then `git commit`.
- An epic is done when the local checks above pass. Agents do not push `main`,
  ask the user to push it or wait for CI.
- The message that reports a landed epic names, under Done, anything in the
  epic that only CI can test, such as a change to the CI workflow or code that
  runs only on Linux.
- When the user asks about CI, run `npm run ci:status`, in the background
  because CI can take 20 minutes. It waits for the run of the commit at
  `origin/main` and prints its result, its link and what failed. Report a
  failure to the user with its cause, not only the link. If the command says
  that `main` has commits that are not pushed, the result is that of an earlier
  push.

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
- Alert mode is off by default and is per chat. `npm run alerts -- on` and
  `npm run alerts -- off` change only the chat whose agent runs them, so run
  them from the agent's shell, not in a terminal: a PreToolUse hook sees the
  command and adds the chat's session id to the list in `alert-mode-on` in the
  shared git folder, or removes it. The command then prints whether the chat is
  on the list, and fails when the hook did not see it.
  `npm run alerts -- off --all` turns it off for every chat and works in a
  terminal too.
- Subagents run in their parent's session, so a coordinator's alert mode covers
  its subagents, in worktrees too; a subagent never turns it on or off.
- A chat loses alert mode when it ends or is cleared, and 7 days after it was
  turned on. Starting, clearing or ending another chat changes nothing. Turn
  it on again after a `/clear` or after resuming a chat that had ended.
- `CLAUDE_ATTENTION_SIGNAL=off` blocks the signal entirely.
- Every run of the script, with alert mode on or off, appends one line (time,
  event, session, whether that session is on the list, reason or none) to
  `alert-hook.log` in the shared git folder beside the list, keeping at least
  the last 300 lines. The exception is a Bash or PowerShell call without an
  alerts command, which logs nothing. Reasons other than a signal's text are
  `turned on`, `turned off` and `turned off for every chat` (event
  `PreToolUse`), the result of the command itself (event `alerts`),
  `reset source=...` (SessionStart or SessionEnd), `disabled-by-env` and
  `bad-input`. When an alert is missing, look there first, at the lines with
  the chat's session id (`echo $CLAUDE_CODE_SESSION_ID` in its shell): no line
  means the hook did not run; `flag=no` means alert mode was off for that chat,
  and its latest `turned off` or `reset` line, or a `turned off for every chat`
  from any chat, says why. With neither, the 7 days had passed.
