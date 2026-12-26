# 02: Test the ps process listing

**Type:** implementation

**What to build:** The process listing for Linux and macOS is tested on every platform. The `ps` branch of `listProcesses` in `scripts/processes.mjs` was rewritten in epic 31 to read start times, and has never run: it was built on Windows. `worktree:clean` uses it to choose which processes to stop. See the [spec](../spec.md).

**Blocked by:** None

**Status:** resolved

- [x] An exported function turns `ps` output into the process list, and `listProcesses` uses it.
- [x] It is tested with recorded output from Linux and macOS, including one-digit days, command lines with spaces and a line it cannot read. The Answer says where each recording came from, and names one that was written from documentation instead.
- [x] A start time that cannot be read is left undefined instead of `NaN`, and the test that identifies a demo treats it as not a match.
- [x] [Landing an epic](../../../conventions/coordinator.md#landing-an-epic) says that the message reporting a landed epic asks the user to push `main`, and names anything that only CI can test.

## Answer

`parsePsOutput` in `scripts/processes.mjs` turns `ps` output into the process list, and `listProcesses` uses it. The tests are in `tests/processes.test.ts` and `tests/demo-record.test.ts`.

**Where the output came from**

- Linux: recorded on 2026-12-26 on Ubuntu 20.04 under WSL 2 (procps-ng 3.3.17). Lines were left out, none was changed.
- Linux with one-digit days: recorded from the same processes, with `TZ` set to a zone 14 days ahead, because no process had started on such a day.
- macOS: **not recorded**, because no Mac was available. It was written from the source of Apple's `ps` (`print.c` and `keyword.c` in `adv_cmds`).
- The unreadable lines were written by hand.

**Changes beyond moving the code**

- `ps` now gets `-ww`. Without it, `ps` cut command lines to `COLUMNS` on Linux, and Apple's source cuts them to 79 characters without a terminal. A cut path can name another worktree, so an unrelated process could have matched.
- A line whose start time does not have the expected form keeps its process ids but gets an empty command line, since where that begins is unknown. It never matches by command line, and still links the current process to its ancestors, which are spared.

**Seen failing first**

- `reads the processes from recorded Linux ps output`: `parsePsOutput is not a function`.
- `leaves a start time undefined when it is not a date` and `a process whose line has no readable start time is never stopped…`: `NaN` instead of `undefined`.
- `lists whole command lines…` is skipped on Windows. Its assertion was run by a separate script in WSL, on the code compiled for the Node.js 12 there: the command line was cut to 23 characters without `-ww` and whole with it.
- `a demo whose start time ps shows unreadably is not stopped` passed at once, since `NaN` was no match either. It failed when the start time check was changed to accept an unknown time.
- The tests for one-digit days, macOS and lines without process ids passed at once: the old pattern read those too.

Still to come: the first CI run after a push, which runs the skipped test on Linux. Nothing has run on macOS.
