# Conventions: implementer

Read before building a ticket, a review fix or a prototype. With
[Always](always.md) and the ticket's own links, this file is all you need to
finish a ticket. Read two more when the work touches their subject:

- [Code](code.md), before writing or changing code, tests, migrations or
  MusicBrainz calls;
- [UI](ui.md), before UI or design work. A prototype follows its design
  rounds, where the tests and checks below are skipped.

## Building a ticket

A review fix follows the same steps without claiming (2) and resolving (7), and
its commit subjects start with the epic alone, `NN: `.

If you are given several small docs-only tickets
([Subagents](coordinator.md#subagents)), do steps 2 to 5 and 7 for each ticket
in turn, installing only the first time, and steps 1, 6, 8 and 9 once: 6 after
the last ticket is resolved.

1. **Confirm the base.** Your branch starts at the tip of the integration
   branch you were given; reset it there if it does not and has no work of
   its own. Work only in the given worktree and use absolute paths in every
   command and edit. The main folder and its branch stay as they are.
2. **Install and claim.** Run `npm ci --silent`, then
   `npm run status -- NN/MM claimed`.
3. **Build test-first**, after checking any claim about an outside service that
   the ticket marks as unverified, as [Specs and tickets](planner.md#specs-and-tickets)
   describes; the `mattpocock-skills:tdd` skill can help. This step
   is done when every acceptance criterion is met and every new or changed
   behavior has a test that you saw fail for the expected reason. Run only the
   test files being changed, with the quick check.
4. **Record what is out of scope.** An issue, recommendation or technical debt
   you find becomes a separate issue instead of a fix in this ticket: the next
   number in the epic's `issues/` folder, with `Status: needs-triage` and a row
   in the epic's `map.md`.
5. **Commit**, with the subject [Always](always.md) asks for.
6. **Merge the integration branch** tip into your branch (for a conflict in a
   map file, see [Worktrees](coordinator.md#worktrees)), then run the full
   check once (a [docs-only ticket](#check-levels) runs the quick one instead),
   in the foreground with a 10-minute timeout, because a subagent that waits
   for a background check stops. Run it as a command of its own, not chained to
   the merge or a commit, whose hook prints `checks passed` too. Fix every
   failure, including one that was there before you. If it is moved
   to the background, see [Check levels](#check-levels).
7. **Resolve.** Tick the acceptance criteria that are met and append an
   `## Answer` to the ticket. For a code ticket, the Answer names the tests
   seen failing in step 3 and their failure in a line or two; docs-only
   tickets and changes to tests alone are exempt. The Answer of every ticket
   that changes tests, also one that changes nothing else, names each test or
   assertion that was removed or weakened, with the reason. Run
   `npm run status -- NN/MM resolved --note '<the decision in one line>'`,
   which also adds the ticket's line under Decisions-so-far in the epic's
   `map.md`, and commit. Keep the single quotes: in double quotes Bash runs
   backticks and expands `$`. Write an apostrophe as `'\''` in Bash and `''`
   in PowerShell.
8. **Leave nothing behind.** Stop every process and background command you
   started (demo, dev server), and leave no uncommitted file. The coordinator
   merges your branch into the integration branch and removes the worktree.
9. **Report briefly**: the commits, the result of the check, decisions the
   ticket did not settle, the issues you recorded, and what you did not verify.
   The report of a review fix also names the tests seen failing in step 3 and
   their failure, with the exemptions of step 7.

## Check levels

The full level includes the quick one.

| Level | Command               | Runs                                                                                    | When                                                                                                                                                                                                           |
| ----- | --------------------- | --------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| quick | `npm run check:quick` | the fast checks, listed as `fastChecks` in [the runner](../../scripts/check-runner.mjs) | while coding, as often as wanted, together with the test files being changed; and at the end of a docs-only ticket                                                                                             |
| full  | `npm run check`       | quick, every test, `build`, `test:standalone`                                           | once per ticket, unless it is docs-only, after merging the integration branch into the ticket branch; and on the integration branch before merging the epic into `main`, unless that commit has already passed |

- A ticket whose whole diff against the integration branch is Markdown files
  is docs-only: it ends with the quick check, after merging the integration
  branch. Any other file in the diff means the full check. That quick check
  does not count as the full check the integration branch passes before the
  epic is merged.
- Commits and merges run the quick level: Git hooks (`.githooks/pre-commit`,
  and `.githooks/pre-merge-commit` for a merge without conflicts) run
  `npm run check:quick` on the whole working tree, not only the staged files,
  and refuse the commit when it fails, or when the installed dependencies are
  missing or do not match `package-lock.json`; then run `npm ci`.
  Rebases, cherry-picks and fast-forwards do not run it. `npm ci` sets the
  hooks up through `core.hooksPath`, which every worktree shares; a checkout
  without the folder has no hooks. Do not skip them with `--no-verify`.
- A third hook, `.githooks/commit-msg`, refuses a commit that changes
  `docs/epics/NN-*/` unless its subject starts with `NN: `, `NN/MM: `, or a list
  of epics and ranges such as `28, 30: ` or `21-22, 24: `; the number of one
  changed epic is enough. It does not check merge commits, and
  reads the subject inside Git's own `fixup!` and `Revert "…"`.
- A refused merge stays in progress: fix the problem, `git add` the fix and run
  `git commit` to finish it, or `git merge --abort` to drop it.
- App tests are defined in [Testing](code.md#testing).
- Code or tests that behave differently on Linux, such as with paths, processes,
  signals or file modes, also run there before the ticket's full check:
  `npm run test:linux -- <test files>`, described in
  [Tests on Linux from Windows](../development.md#tests-on-linux-from-windows).
  It queues as every test run does, so run it in the foreground with a
  10-minute timeout too.
- Implementers run the full check as [step 6](#building-a-ticket) says; other
  sessions may run it either way [Always](always.md) allows.
- Every test run queues by itself: `npm run check`, `npm run check -- test`,
  `npm test`, `npm run test:files` and `npm run test:linux`. Only one goes at a
  time on the machine, because overlapping ones cause false timeouts. A second
  one prints `wait  for the checks running in <worktree> (process <id>)` and
  starts when the first ends; let it wait. The lock is `full-check.lock` in the shared git
  folder, and the next run takes over the lock of a process that has died.
  Delete it by hand only when the named process is alive but is not a test
  run, which happens when the system reuses a dead run's id. The quick level and
  named checks without `test` do not wait. Tests started with `node --test`
  directly do not queue, so start them with the commands above.
- A subagent's foreground command is moved to the background after about 180
  seconds, queued or running, whatever its timeout. If it is the check of
  [step 6](#building-a-ticket) or another test run, start no second one and do not
  end your turn, or the coordinator gets an empty report. Run
  `npm run check:wait` in the same worktree, in the foreground, until it gives a
  result. It waits for that worktree's `npm run check`, `npm test`,
  `npm run test:files` or `npm run test:linux`, for at most 150 seconds at a
  time, and prints only the result, with the extract and the log of what failed. Its exit code is 0
  for passed, 1 for failed, 2 for still queued or running (run it again), and 3
  for a run that was broken off or was never started, or if the command itself
  fails. Runs of only fast checks,
  such as those of a Git hook, are not waited for. If you give up, stop the run
  as the next bullet says.
- Stop a check or test run of yours with its whole process tree. Killed alone,
  it frees the queue while its tests run on, and the next run's tests then
  overlap with them. On Windows, run `taskkill /PID <id> /T /F` in PowerShell with the
  process id in `full-check.lock`, after checking that the lock names your
  worktree; for a run still waiting, stop the background command itself.
- Fast-forwarding a branch to a checked commit needs no rerun. For merging a
  moved `main`, see
  [Several epics at a time](coordinator.md#several-epics-at-a-time). Do not
  repeat passing runs for extra stability unless diagnosing a flaky test. After a small fix to
  a failing test, rerun only that test file, then the level that failed once.
- A failing fast check skips the slower ones. `npm run check -- lint test`
  runs only the named checks.
- Each check's output goes to `.scratch/check-logs/`. A run prints one line per
  check, and for a failure a short extract of the lines that explain it, with
  the failing tests' names first. Open a log only when the extract is not
  enough, and never read a passing check's log.
- For timings, read the two JSON files in `.scratch/check-logs/`, not the logs
  or their modification times. `summary.json` has each check's exit code and
  seconds from the last check run at any level. `test-timings.json` has each
  test file's seconds, slowest first, from the last test run; a run of
  only some test files replaces it with just those.
- The slowest test file sets the time of a full check, since test files run
  [several at a time](../development.md#checks-and-production-runs). When a
  test fails only sometimes, look for a fixed wait in it, or for work left over
  from an earlier step, instead of lowering `DISCFOLIO_TEST_CONCURRENCY`.
- The full check warns when it takes longer than 5 minutes. Look in
  `test-timings.json` for a slow file.

## Dependencies

- Use the Node.js version specified by `package.json` and `.nvmrc`, and npm.
  Install from the committed lockfile with `npm ci`; commit lockfile changes
  when changing dependencies.
- Add dependencies only when they solve a real need; prefer existing platform
  and project tools where practical.
