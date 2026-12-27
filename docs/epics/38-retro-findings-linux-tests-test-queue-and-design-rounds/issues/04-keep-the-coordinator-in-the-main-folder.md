# 04: Keep the coordinator in the main folder

**Type:** implementation

**What to build:** `scripts/branch-guard.mjs` refuses a coordinator's command that would leave its shell in a worktree, such as a bare `cd .claude/worktrees/23-01 && git status`, and names the forms to use instead: `git -C <path>` and `( cd <path> && … )`. See the [spec](../spec.md).

**Blocked by:** None

**Status:** resolved

- [x] The Answer records what the PreToolUse input of a subagent's Bash call has that the coordinator's lacks, from a real recording, and a scrubbed fixture of it is in `tests/fixtures/hook-input/`. If nothing tells them apart, the ticket becomes `needs-info` with that finding, and nothing else is built.
- [x] In the main session, a Bash or PowerShell command that ends inside a worktree under `.claude/worktrees/` is refused with the message above.
- [x] Allowed: a `cd` in a subshell, a command that returns to the main folder, any command of a subagent, and any command of a session that was started in a worktree.
- [x] The guard is tried once in a real session, with a subagent, and the Answer records it.
- [x] [Worktrees](../../../conventions/coordinator.md#worktrees) mentions the guard.

## Answer

**What tells them apart.** Recorded on 2026-12-27 in a headless `claude -p` session (Claude Code 2.1.358, Windows) that ran Bash and PowerShell calls itself and through one subagent. A subagent's PreToolUse input has two fields that the main session's lacks: `agent_id` and `agent_type`. `session_id`, `prompt_id`, `cwd` and the `CLAUDE_PROJECT_DIR` variable are the same for both. The guard reads `agent_id`. The scrubbed fixture is `PreToolUse.Bash.subagent.json`.

Also seen in the recordings:

- Bash and PowerShell share the session's folder, and a subagent starts in the folder the coordinator's shell is in.
- A `cd` in a background command, or in a command that fails, does not move the shell. The guard therefore allows background commands; it cannot foresee a failure.
- `CLAUDE_PROJECT_DIR` is the worktree in a session started there. After the `EnterWorktree` tool it stays the main folder, while `cwd` is the worktree.

**What the guard does.** It refuses a Bash or PowerShell command of the main session that moves its shell into a worktree under `.claude/worktrees/` of the folder the session started in. The message names `git -C <path>` and `( cd <path> && … )`, and `Push-Location …; Pop-Location` for PowerShell, whose parentheses are no subshell. `shellCommands` now gives `{ …; } | tail`, `for …; done | tail` and `… &` a scope of their own in Bash, as Bash does, so these are allowed.

Limits on the side of allowing:

- A shell that already is in a worktree is not stopped there, because the input is the same after `EnterWorktree`. Only a move into another worktree is refused.
- A folder that starts with a variable, `$(…)` or `~` is unknown, so `cd "$DIR"` is allowed.
- `cd <worktree> && while …; do …; done & git checkout -b x` is allowed, as before this epic, though Bash runs the `cd` in the background and the checkout in the main folder: the `;` of the loop ends the list that `&` is taken to cover.

Limits on the side of refusing. These commands of the main session do not move its shell, but the guard reads them as if they did. A subagent's are allowed:

- a `cd` in a pipe without braces, such as `cd <worktree> | cat` or `echo x | while read l; do cd <worktree>; done`;
- `if …; then cd <worktree>; fi &`, for the same reason as the loop above;
- a function that is only defined, such as `f() { cd <worktree>; }`;
- PowerShell's `Start-Job { Set-Location <worktree> }`, whose block runs in another process.

**Trial.** A real headless session in a scratch project with this guard as its only hook: `cd .claude/worktrees/w1 && git status --short` (Bash) and `Set-Location .claude/worktrees/w1; …` (PowerShell) were refused, `( cd .claude/worktrees/w1 && pwd )` ran, both forms ran in its subagent, and `pwd` afterwards was still the main folder.

**Folders other than worktrees**, such as the coordinator's `cd docs/epics; for …`: covering them would be simple, by refusing any last folder other than the start folder when the shell is there. It is not built; it would also refuse harmless moves.

**Tests seen failing first:** in `tests/branch-guard.test.ts` "refuses a command that leaves the shell in a worktree" (no `driftReason` yet), and "allows a command that does not leave the shell in a worktree" (after the first build, on a bare `cd` at the end, which goes to the home folder); in `tests/shell-commands.test.ts` "gives a piped or background group a scope of its own in Bash" (`{ cd a && ls; } | tail` shared the scope). In `tests/hook-input.test.ts` "branch guard stops only the main session from moving into a worktree" was seen failing with the old guard put back (exit code 0 instead of 2). The three files also pass on Linux.
