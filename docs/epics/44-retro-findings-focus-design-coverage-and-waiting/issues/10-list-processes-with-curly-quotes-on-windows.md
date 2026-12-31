# 10: List processes with curly quotes on Windows

**Type:** implementation

**What to build:** `listProcesses` in `scripts/processes.mjs` reads every process on Windows, whatever characters its command line has. Found while building [06](./06-reach-more-states-with-npm-run-shot.md).

PowerShell writes the list in the console's code page (437 here), which has no curly quotes and writes `“` as a plain `"`. That ends the JSON string early, so `JSON.parse` throws `Expected ',' or '}' after property value`. While any process on the machine has a curly quote in its command line, such as an agent's Bash heredoc, `npm run test:files` and `npm run check:wait` stop with that error, and so may the other callers of `listProcesses`. Writing the list as UTF-8, with `[Console]::OutputEncoding`, may be enough.

**Blocked by:** None

**Status:** resolved

- [x] `listProcesses` lists a process whose command line has curly quotes, and keeps the quotes.

## Answer

Already fixed by [41/01](../../41-album-wishes-and-direct-wishlist/issues/01-choose-the-wish-popover-hints-and-confirmation.md) in "Read the Windows process list as UTF-8", taken over here as commit `28ceba9`: PowerShell now writes the list as UTF-8. The test "lists a command line with characters outside the OEM code page" in `tests/processes.test.ts` starts a process with curly quotes and an `ā`. It passes in the full check. The old `listProcesses` was run against such a process and failed with `Expected ',' or '}' after property value in JSON`. No test was removed or weakened.
