# Conventions: always

Hard rules for every session. CLAUDE.md imports this file; the other parts
are listed in the [conventions index](../conventions.md).

- **Oxfmt is the only formatter**: use `npm run format` and
  `npm run format:check`, or `npx oxfmt` on named files. **NEVER run
  Prettier** (`prettier`, `npx prettier`, an editor's Prettier command), not
  even with `--check`: it formats Markdown and tables differently, so its
  warnings are wrong for this project and its writes undo Oxfmt's formatting.
  Agents have reached for Prettier several times.
- The checks have three levels: `npm run check:quick` (seconds),
  `npm run check:normal` (about 3 minutes) and `npm run check`, the full
  level. Which one to run when is in [Check levels](workflow.md#check-levels).
  `npm run format` and `npm run lint:fix` fix most failures.
- **ALWAYS run the full `npm run check` as a background command**, never in
  the foreground and never chained after other commands in one foreground
  call. Its app tests make it take longer than an agent's 10-minute command
  limit, so a foreground run is cut off or blocks the session. A PreToolUse
  hook (`scripts/full-check-guard.mjs`) enforces this: it denies a full check
  whose call does not set `run_in_background`. Wait for its completion notice
  instead of polling. `check:quick` and `check:normal` may
  run in the foreground; give `check:normal` a 10-minute timeout.
- Do epic and ticket work in git worktrees under `.claude/worktrees/`. The
  main repository folder stays on `main`, so the user can run `npm run dev` or
  `npm run demo` there; merge into `main` from it without switching branches.
  The rest of the worktree workflow is in
  [Agent workflow and token use](workflow.md#agent-workflow-and-token-use).
- Never read, open, inspect, copy, or print `.env` files or their contents
  (also denied in `.claude/settings.json`). Do not infer, display, log, or
  commit secret values. For an authenticated request explicitly authorized by
  the user, use credentials only through server-side runtime configuration and
  send them only to the intended service using its authentication mechanism;
  never place them in URLs or client code.
- A message to the user that reports progress or ends a turn uses three
  headings, in this order: `## Done` (what finished, with its result),
  `## Next` (what runs now or comes after), and `## Needed from you` (the
  decision or action the user must take, one per line, each a plain question
  or instruction). Include only the sections that have something new; a
  short answer to a question needs no headings. Leaving out Needed from you
  means nothing is needed. Background detail goes under Done or Next, never
  under Needed from you.
- Never write an epic yourself (spec, map, tickets or map rows), and never
  offer to, unless the user runs `/plan-epic` or `/deliver-epic`. When a
  discussion or grilling session ends with agreed work, summarize it and
  tell the user to run `/plan-epic` (spec and tickets) or `/deliver-epic`
  (spec, tickets, then implementation) in this chat. Put that instruction
  under `## Needed from you`.
- At the start of an epic implementation, ask the user whether to turn on
  alert mode, and run `npm run alerts -- on` if they say yes;
  `npm run alerts -- off` turns it off. How it works and how to debug it is in
  [Alert mode](workflow.md#alert-mode).
