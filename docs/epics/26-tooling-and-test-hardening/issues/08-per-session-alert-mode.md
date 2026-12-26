# 08: Per-session alert mode

**Type:** implementation

**What to build:** The decision for [25/09](../../25-agent-session-reliability/issues/09-reset-alert-mode-only-for-the-chat-that-turned-it-on.md). Alert mode is kept per session instead of per repository.

- **The list.** The flag in the shared git folder becomes a list of session ids, each with the time it was added.
- **Turning it on and off.** A PreToolUse hook on Bash and PowerShell sees `npm run alerts -- on` or `off` and adds or removes the calling session's `session_id`. It reads the command text through `scripts/shell-commands.mjs`, as the branch guard does. `npm run alerts -- off --all` clears every session.
- **Signals.** The Stop, Notification and AskUserQuestion hooks signal only for sessions in the list.
- **Resets.** SessionStart `startup` or `clear` removes only that session's own entry, and so does a new SessionEnd hook. Entries older than 7 days are dropped on every hook run.
- **Subagents** run in their parent's session, so a coordinator's alerts still cover its subagents in worktrees.
- **Log and docs.** Each `alert-hook.log` line names its session. Rewrite the alert-mode parts of `docs/conventions/always.md` and `coordinator.md` (alert mode, the log) and the comments in `scripts/attention-signal.mjs` to match.

**Blocked by:** None

**Status:** ready-for-agent

- [ ] Tests: with two sessions, one turns alerts on and the other starts or clears, and the first still gets its signal.
- [ ] Tests: `off` clears only the calling session, `off --all` clears every session, and entries older than 7 days are dropped.
- [ ] `.claude/settings.json` wires the new PreToolUse and SessionEnd hooks, and the conventions describe per-session alert mode.
