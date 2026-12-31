# 10: List processes with curly quotes on Windows

**Type:** implementation

**What to build:** `listProcesses` in `scripts/processes.mjs` reads every process on Windows, whatever characters its command line has. Found while building [06](./06-reach-more-states-with-npm-run-shot.md).

PowerShell writes the list in the console's code page (437 here), which has no curly quotes and writes `“` as a plain `"`. That ends the JSON string early, so `JSON.parse` throws `Expected ',' or '}' after property value`. While any process on the machine has a curly quote in its command line, such as an agent's Bash heredoc, `npm run test:files` and `npm run check:wait` stop with that error, and so may the other callers of `listProcesses`. Writing the list as UTF-8, with `[Console]::OutputEncoding`, may be enough.

**Blocked by:** None

**Status:** needs-triage

- [ ] `listProcesses` lists a process whose command line has curly quotes, and keeps the quotes.
