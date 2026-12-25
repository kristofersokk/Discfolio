# 10: Keep the signal window alive after the hook exits

**Type:** implementation

**What to build:** With alert mode on, a Stop hook found the flag and a reason (logged `flag=yes reason=...`), yet no window showed. Run by hand, `node scripts/attention-signal.mjs --test` showed it. Claude Code stops a hook's whole process tree when the hook exits, so the detached PowerShell child died with it. Start the Windows signal through WMI (`Win32_Process.Create`) so it runs outside that tree, and pass the reason as base64, since WMI passes no environment.

**Blocked by:** None

**Status:** resolved

- [x] The Windows launcher starts the window through WMI and carries the reason as base64; tested as a module.
- [x] Started from a process tree that is killed straight after the script exits, the window still shows.

## Answer

`windowsSignalCommand` in `scripts/attention-signal.mjs` builds a PowerShell command that runs `Invoke-CimMethod Win32_Process Create` with the console hidden (`Win32_ProcessStartup.ShowWindow = 0`); `signal` runs it synchronously (8 s timeout) on Windows. `scripts/attention-signal.ps1` takes `-ReasonBase64`. The test in `tests/attention-signal.test.ts` checks the WMI call and that the base64 round-trips, including quotes and non-ASCII text. A hook-like run (script started, its tree killed with `taskkill /T` as soon as it exited) still showed the window, and the user confirmed it was visible.

## Comments
