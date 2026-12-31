# 06: Read the Windows process list as UTF-8

**Type:** bug

**Status:** needs-triage

**Found in:** [01](./01-choose-the-artist-page-layout.md), during its full check.

`listProcesses` in `scripts/processes.mjs` asks Windows PowerShell for every process as JSON and parses the output. When any process on the machine has a typographic quote such as `“` in its command line, it arrives as a plain `"` and the JSON no longer parses: `Expected ',' or '}' after property value in JSON`. Demo records, worktree cleaning, ticket landing and their tests then all fail, for as long as that process runs. Here it was a shell of another worktree.

Starting the PowerShell command with `[Console]::OutputEncoding=[Text.Encoding]::UTF8;` made the same process list parse.
