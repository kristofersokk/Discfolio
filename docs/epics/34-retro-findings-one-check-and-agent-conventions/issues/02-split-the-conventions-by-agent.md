# 02: Split the conventions by agent

**Type:** implementation

**What to build:** Each kind of agent has one conventions file with the rules it needs: coordinator, implementer, reviewer and planner, beside `always.md` for every session. `code.md` and `ui.md` stay as shared reference, and `workflow.md` is gone. A coordinator's prompt can point an implementer to `implementer.md` and the ticket, with nothing to repeat. Use the `writing-for-agents` skill for the wording. See the [spec](../spec.md).

**Blocked by:** 01

**Status:** resolved

- [x] `docs/conventions/` has `coordinator.md`, `implementer.md`, `reviewer.md` and `planner.md`, and `workflow.md` is removed.
- [x] An implementer needs only `always.md`, `implementer.md` and the ticket's own links to finish a ticket; `code.md` and `ui.md` are read when the ticket touches code or UI.
- [x] `implementer.md` covers what the coordinator repeated in every prompt of epics 29 and 30: the base branch, working only in the given worktree with absolute paths, claiming, test-first work, merging the integration branch, the full check, resolving, commit subjects, recording out-of-scope problems, leaving nothing running, and a short report that names what was not verified.
- [x] Rules that only a review enforces are in `reviewer.md`.
- [x] Each rule is in one file, and the others link to it. The Answer lists every rule of `workflow.md` with its new place, or why it was dropped.
- [x] CLAUDE.md, `docs/conventions.md`, `docs/agents/`, the project skills, script comments and open epics point to the new files, and no link to `workflow.md` is left outside resolved epics.
- [x] The implement-epic skill tells the coordinator to give each subagent its role's file.

## Answer

`workflow.md` is split into [coordinator](../../../conventions/coordinator.md), [implementer](../../../conventions/implementer.md), [reviewer](../../../conventions/reviewer.md) and [planner](../../../conventions/planner.md). A coordinator's prompt to an implementer needs only the worktree, the branches and the ticket.

Where each rule of `workflow.md` went. "Tracker" is `docs/agents/issue-tracker.md`.

| Rule                                                                       | New place                                                                                                        |
| -------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| **Issue tracking**                                                         |                                                                                                                  |
| Epics live in `docs/epics/`, not `.scratch/` (ADR 0003)                    | Tracker, introduction                                                                                            |
| Epic and issue numbering                                                   | Dropped: the tracker already had it                                                                              |
| Keep the epic map up to date, and when                                     | Tracker, Conventions                                                                                             |
| Claim an epic on `main` before its integration branch                      | Coordinator, Starting an epic                                                                                    |
| Statuses only through `npm run status`; what `status:check` refuses        | Tracker, Wayfinding                                                                                              |
| Commit subjects                                                            | Always, since every agent commits                                                                                |
| Every issue list has a current map                                         | Dropped: the tracker already had it                                                                              |
| Turn lasting decisions of a spec into conventions or ADRs                  | Planner, Specs and tickets. "The part for when they are needed" is now "the file of the agent that follows them" |
| `grill-with-docs` is for discussion only; the user invokes the spec skills | Planner, Which skill                                                                                             |
| What a grilling session ends with                                          | Always has the rule; Planner links to it                                                                         |
| `to-spec` makes a new epic, or several                                     | Planner, Specs and tickets                                                                                       |
| `to-tickets` splits on its own judgement                                   | Planner, Specs and tickets                                                                                       |
| `implement-spec` merges to `main` and cleans up                            | Coordinator, Landing an epic                                                                                     |
| A spec is implemented when all CI checks pass locally                      | Coordinator, Landing an epic                                                                                     |
| **Agent workflow and token use**                                           |                                                                                                                  |
| Work in worktrees, removed after the merge; what the branch guard blocks   | Coordinator, Worktrees                                                                                           |
| Hooks read command text from both shells                                   | Dropped as a duplicate: Code, Node.js modules and scripts, has it                                                |
| The coordinator stays in the main folder                                   | Coordinator, Worktrees                                                                                           |
| Alert mode in the main folder covers worktrees                             | Coordinator, Alert mode                                                                                          |
| `worktree:clean` after each merge                                          | Coordinator, Worktrees                                                                                           |
| Implementers stop every process they start                                 | Implementer, Building a ticket, step 8                                                                           |
| One implementer at a time within an epic                                   | Coordinator, Subagents                                                                                           |
| A fresh subagent per ticket, with pointers                                 | Coordinator, Subagents                                                                                           |
| Smaller models for routine work                                            | Coordinator, Subagents                                                                                           |
| Keep command output short                                                  | Always, since every agent runs commands                                                                          |
| Run only the test files being changed                                      | Implementer, Building a ticket, step 3                                                                           |
| The agent that takes screenshots checks them                               | UI, User flows and visual clarity, since the agent taking them reads that file                                   |
| A fresh prototype agent after about five rounds                            | Coordinator, Design rounds                                                                                       |
| One combined review per epic                                               | Coordinator, Review                                                                                              |
| Hook scripts are tested against recorded input                             | Reviewer                                                                                                         |
| No CSS overrides of shared components' look                                | Reviewer                                                                                                         |
| A design round for a review fix that changes the UI                        | Coordinator, Design rounds                                                                                       |
| A fresh conversation per implementation run                                | Coordinator, Starting an epic                                                                                    |
| When to ask for a retro                                                    | Coordinator, Asking for a retro                                                                                  |
| Approved retro findings become tickets                                     | Planner, From findings to tickets                                                                                |
| **Check levels** (the table and every rule below it)                       | Implementer, Check levels                                                                                        |
| **Several epics at a time** (every rule)                                   | Coordinator, Several epics at a time                                                                             |
| **Alert mode** (every rule)                                                | Coordinator, Alert mode                                                                                          |
| **Node.js and dependencies**                                               |                                                                                                                  |
| Node.js version, npm, lockfile; adding dependencies                        | Implementer, Dependencies                                                                                        |
| ES modules, `node:` imports, Node-only modules on the server               | Code, Node.js modules and scripts                                                                                |
| `windowsHide: true`                                                        | Code, Node.js modules and scripts                                                                                |

New in `implementer.md`, from the prompts of epics 29 and 30: confirming the base, working only in the given worktree, building with the `tdd` skill, fixing failures that were there before, leaving no uncommitted file, leaving the merge to the coordinator, and the short report. The steps for resolving a ticket and recording out-of-scope problems moved there from the tracker, which links to them.

The open tickets of epics 26, 31, 33 and 34 name the new files. Resolved epics 28 and 30 still link to `workflow.md`, as history.
