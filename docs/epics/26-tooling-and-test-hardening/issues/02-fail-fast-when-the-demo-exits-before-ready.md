# 02: Fail fast when the demo exits before it is ready

**Type:** implementation

**What to build:** The fix for [16/13](../../16-retro-findings-checks-and-design-rounds/issues/13-fail-fast-when-the-demo-exits-before-ready.md). `npm run shot` starts the demo through `scripts/start-detached.mjs`, which cannot report the demo's exit, so a demo that crashes on start leaves `shot` waiting the full 180 seconds. Make `shot` fail within seconds: notice that the demo record never appears while no demo process is running, or have the demo write a failure record.

**Blocked by:** None

**Status:** resolved

- [x] A demo that exits during start makes `npm run shot` fail within seconds, naming the cause.

## Answer

`npm run shot` watches the process of the demo it waits for and fails as soon as that process is gone without a URL in the demo record. Tried with a real demo and a bad `PORT`, the shot failed after 3 seconds with the demo's own error.

- **Cause.** `startDetached` takes an optional `log` file and returns a process id. `shot` sends the demo's output to `.scratch/demo.log` (named after the build, like the record) and prints its last 20 lines in the error.
- **Windows.** `Start-Process` would pass on the output pipes if it redirected the output itself, so `cmd` writes the log and stays until the demo ends. Its id is the one returned.
- **A demo started elsewhere.** If it exits while `shot` waits for it, `shot` also fails, and says where that demo's output is.
- **Two demos at once.** If the demo `shot` started gives way to one started just before it, `shot` waits for that one.

Tests seen failing first, in `tests/shot-demo-start.test.ts`, which runs the real script in a temporary folder with a small stand-in for the demo:

- `a demo that exits during start fails the shot and names the cause`: the shot was still waiting at the test's 30-second limit (status `null !== 1`).
- `a demo started elsewhere that exits while the shot waits fails the shot`: the message did not name the other demo and gave its log as `undefined`.
- `a shot whose demo gives way to another one waits for that one`: the shot failed instead of waiting for the other demo.

The POSIX branch of `startDetached` was not run, since the work was done on Windows.
