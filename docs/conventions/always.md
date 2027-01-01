# Conventions: always

Hard rules for every session. CLAUDE.md imports this file; the other parts
are listed in the [conventions index](../conventions.md).

- **Oxfmt is the only formatter**: use `npm run format` and
  `npm run format:check`, or `npx oxfmt` on named files. **NEVER run
  Prettier** (`prettier`, `npx prettier`, an editor's Prettier command), not
  even with `--check`: it formats Markdown and tables differently, so its
  warnings are wrong for this project and its writes undo Oxfmt's formatting.
  Agents have reached for Prettier several times.
- The checks have two levels: `npm run check:quick` (seconds) and
  `npm run check`, the full level (about 2 minutes). Which one to run
  when is in [Check levels](implementer.md#check-levels).
  `npm run format` and `npm run lint:fix` fix most failures.
- The full check may run in the foreground, with a 10-minute timeout, or in
  the background. In the background, wait for its completion notice instead of
  polling. Implementers follow
  [step 6 of Building a ticket](implementer.md#building-a-ticket).
- Do epic and ticket work in git worktrees at `.claude/worktrees/<name>`,
  such as `.claude/worktrees/48-06` for ticket 48/06. This is the only allowed
  place: never create a worktree beside the main folder or anywhere else,
  because `ticket:land` and `worktree:clean` only look there. A hook
  refuses `git worktree add` and `move` to another place. The main repository
  folder stays on `main`, so the user can run `npm run dev` or `npm run demo`
  there; merge into `main` from it without switching branches.
  The rest of the worktree workflow is in
  [Worktrees](coordinator.md#worktrees).
- Start each commit subject with the work's number: `NN/MM: ` for work on
  ticket MM of epic NN, as in `12/04: Show owned Releases in their rows`, and
  `NN: ` for work on the epic as a whole, such as claiming or resolving it or
  its review. A commit that changes several epics, such as a triage, may list
  them: `28, 30: ` or `21-22, 24: `. A merge commit takes the number of the branch it lands in.
  Commits that belong to no epic, such as tooling or convention changes, have
  no prefix. A `commit-msg` hook refuses a commit that changes an epic's folder
  without its number.
- Delete by a literal path or `"${VAR:?}"` ([why](../development.md#agent-shells)).
- Keep command output short, for example with `npm ci --silent` and quiet git
  options.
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
- In every chat message to the user, make each mention of an epic or ticket a
  Markdown link to its file, with a path relative to the repository root: a
  ticket to its file in `issues/`, as in
  `[12/04](docs/epics/12-releases-list-and-shared-format-selector/issues/04-act-on-releases-from-their-rows.md)`,
  and an epic to its `spec.md`, or its `map.md` if it has no spec. Look the
  path up instead of guessing it. If the file is not on `main` yet, link to it
  in its worktree and name the branch. If no file exists, write plain text.
- A discussion or grilling session never writes an epic (spec, map, tickets or
  map rows), and never offers to, unless the user runs `/plan-epic` or
  `/deliver-epic`. When it ends with agreed work, summarize it and tell the
  user to run `/plan-epic` (spec and tickets) or `/deliver-epic` (spec,
  tickets, then implementation) in this chat. Put that instruction under
  `## Needed from you`. A triage or retro session writes the epics and tickets
  the user agreed to itself, without `/plan-epic`.
- A grilling session starts by reading [the ideas file](../ideas.md), and
  deals with each idea it takes up as [Ideas](planner.md#ideas) says.
- At the start of an epic implementation, ask the user whether to turn on
  alert mode, and run `npm run alerts -- on` if they say yes;
  `npm run alerts -- off` turns it off. Both change only the chat whose agent
  runs them. How it works and how to debug it is in
  [Alert mode](coordinator.md#alert-mode).
