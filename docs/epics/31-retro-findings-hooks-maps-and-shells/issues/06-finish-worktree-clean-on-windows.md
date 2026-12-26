# 06: Make worktree:clean finish on Windows

**Type:** implementation

**What to build:** One `npm run worktree:clean` call removes the worktree and its merged branch. In epics 29 and 30 it stopped halfway with EPERM in 4 of 12 cleanups, and three of those left a merged ticket branch that was deleted by hand. This ticket takes over [26/07](../../26-tooling-and-test-hardening/issues/07-stop-a-worktrees-demo-in-worktree-clean.md), with its follow-ups 25/07 and 25/11. See the [spec](../spec.md).

- Before removing, it stops the demo listed in the worktree's `.scratch/demo.json` record, along with its child processes. `npm run demo` starts Next with relative paths, so no command line names the worktree.
- An EPERM or EBUSY just after an agent finished is usually brief, so the folder removal is retried for longer than today's five quick tries.
- A removal that still fails names the processes found and says that a process started with relative paths, or a shell whose working folder is the worktree, may hold the folder. It does not read other processes' working folders with native calls.
- A rerun finishes a removal that stopped halfway, including the branch, although Git no longer lists the worktree.

**Blocked by:** None

**Status:** resolved

- [x] On a worktree with `npm run demo` running, the command stops the demo and removes the worktree (also meets 25/03's open demo criterion).
- [x] An EPERM or EBUSY on the first attempts is retried, and the folder and the merged branch are removed; tested against a fixture.
- [x] An EPERM that remains after the retries fails with a message naming the processes found and the two likely causes.
- [x] After a removal that stopped halfway, running the command again removes the rest and deletes the merged branch; tested against a fixture.
- [x] A cleanup run right after a subagent reports is tried for real, and the Answer records the result.

## Comments

2026-12-26, from the retro of epics 29 and 30: the four failures were 30-03,
30-check-a, 29-02 and 29-03. Three came right after the worktree's agent had
reported. No agent ever worked in 30-check-a, where only a test run had finished
minutes earlier. A second call shortly after always removed the folder. What
held it was not found.

2026-12-26, from the retro of epic 34: 5 of 8 cleanups stopped with EPERM
(34-01, 34-04, 34-05, 34-06 and 34-review), all right after the worktree's agent
had reported. A second call removed the folder each time but left the merged
branch, which was deleted by hand.

## Answer

`npm run worktree:clean` (`scripts/worktree-clean.mjs`) now does this:

- It stops the demo in `.scratch/demo.json` with `stopDemo` from `scripts/demo-record.mjs`, which also removes the demo's temporary folder.
- It retries a folder removal that fails with EPERM, EBUSY, EACCES or ENOTEMPTY every half second for 30 seconds, instead of 4.5 seconds in all.
- It deletes the folder itself after any "failed to delete" from Git, not only "Invalid argument". With a real process holding the folder, Git said "Permission denied", which the old script passed on without trying itself.
- It notes the branch in `worktree-clean/<name>` in the shared git folder before removing, and deletes the note when finished. A rerun reads it, because Git drops the worktree, and with it the branch name, even when the folder stays. The rerun still deletes only a branch that is merged and not checked out elsewhere. A folder left without a note is removed, with a line saying to delete its branch by hand.

Tried for real on 2026-12-26, from the main folder with this branch's script:

- A scratch worktree with `npm run demo` running on its own port: the demo stopped, and one call removed the folder, worktree and branch.
- A process started with a relative path in a scratch worktree: the command failed after 30 seconds with the message. The rerun waited until the process ended, then removed the folder and the branch.
- The halfway worktree 31-03: one call removed the folder and its branch. The old script had left no note, so it was written by hand first.

**What held the folders is still not known.** Git's fsmonitor daemon does not explain it: three scratch worktrees with installed dependencies were removed at the first try while their daemon ran, the same as three whose daemon was stopped first. So the command does not stop daemons. The removal of 31-03 had stopped in `node_modules/@tailwindcss/oxide-win32-x64-msvc`, which holds a native addon, but by the time of this ticket nothing held it.

The coordinator ran the command on this ticket's own worktree on 2026-12-26, soon after the subagent had reported and its branch was merged. Git failed with "Invalid argument", the folder was held (EPERM), and the retries removed it and the merged branch in the same call, which took 20 seconds.

The full check also failed once on a race in `tests/artwork-transition-browser.app.test.ts`, which read a closing dialog's style after the dialog could be gone. It now finds and reads it in one step.
