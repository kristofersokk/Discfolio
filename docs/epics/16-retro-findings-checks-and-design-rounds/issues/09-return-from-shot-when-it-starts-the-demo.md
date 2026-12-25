# 09: Return from the shot command when it starts the demo

**Type:** implementation

**What to build:** When `npm run shot` finds no running demo, it starts one in the background, takes its screenshots and then never returns, although the files are written. The command returns as soon as its screenshots are written, and the demo keeps running for later shots.

**Blocked by:** None

**Status:** resolved

- [x] Run with no demo running, the command writes its screenshots and exits with code 0.
- [x] The demo it started stays up and the next shot reuses it.
- [x] Covered by a test or a scripted check that fails if the command hangs.

## Answer

- **Cause.** On Windows, a process spawned with `stdio: 'ignore'` still inherits the parent's inheritable handles, including the output pipe of `npm run shot | tail` or an agent's command capture. The demo kept that pipe open, so the caller never saw the output end, although `shot` itself had exited.
- **Fix.** `scripts/start-detached.mjs` starts the demo with PowerShell's `Start-Process` on Windows (no handle inheritance) and a plain detached spawn elsewhere. `shot` uses it.
- `tests/start-detached.test.ts` runs a launcher through a shell pipeline (`cmd ... | findstr` or `sh ... | cat`) and fails if the pipeline does not end within 15 s or the detached program is not still running afterwards. It failed before the fix.
- Checked for real with no demo running: `npm run shot -- ... | tail` wrote its PNG, exited 0 in 8 s, and a second shot reused the demo.
