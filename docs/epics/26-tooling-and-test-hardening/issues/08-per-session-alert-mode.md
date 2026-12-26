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

**Status:** resolved

- [x] Tests: with two sessions, one turns alerts on and the other starts or clears, and the first still gets its signal.
- [x] Tests: `off` clears only the calling session, `off --all` clears every session, and entries older than 7 days are dropped.
- [x] `.claude/settings.json` wires the new PreToolUse and SessionEnd hooks, and the conventions describe per-session alert mode.

## Answer

`alert-mode-on` in the shared git folder now holds one `<time> <session id>` line per chat. `runHook` in `scripts/attention-signal.mjs` handles every hook, and `npm run alerts -- on|off` itself only reports.

- **On and off.** The script also runs as a PreToolUse hook on Bash and PowerShell. It finds `npm run alerts -- on|off` (or the script run with `node`) through `shell-commands.mjs`, also after `cd`, behind `X=1` and inside `bash -c`. It acts before the permission check, so a command that is then denied still counts.
- **The command's own answer.** It compares `CLAUDE_CODE_SESSION_ID` with the list, and fails with an explanation when the hook did not see it, for example in a terminal or in a chat that has not loaded the hook. `off --all` also clears the list itself, so it works in a terminal.
- **Resets.** SessionStart `startup|clear` and SessionEnd (every reason) run `--reset`, which removes only their own `session_id`. A chat that ended and is resumed has to turn alerts on again.
- **Old flag file.** Its lone time names no chat, so it counts for none and the next hook run removes it. A chat with alerts on when this lands has to turn them on again.
- **Log.** Each line has `session=<id>`. A Bash or PowerShell call without an alerts command logs nothing, since those would push the useful lines out of the log.
- **Known limit.** The list is read and written without a lock, so when two chats change it in the same instant, or one changes it while another hook run drops an old entry, one change can be lost. A run that only reads never loses anything: the list is replaced in one step, so a reader finds the old or the new one (fixed in the [review](../spec.md#review-2026-12-26)).

Tests seen failing first, in `tests/alert-sessions.test.ts` unless noted:

- `SessionStart startup`, `SessionStart clear` and `SessionEnd other` `turns alerts off for its own chat and no other`: the first chat got no signal (`false !== true`).
- `off turns alerts off for the calling chat only` and `off --all turns alerts off for every chat`: the chat still signalled (`true !== false`).
- `any hook run drops the chats added more than 7 days ago`: the old entry was still in the file.
- `a flag file of the old format counts for no chat and is cleaned up`: the file was still there.
- `alerts commands are read in the syntax of either shell`: `off` had no effect (`true !== false`).
- `each log line names its chat, and other shell calls log nothing`: lines had no `session=`.
- `the script turns alerts on through its hook and says whether that worked`: `on` without the hook exited with 0 instead of 1.
- `the settings wire the attention signal to every event it handles` (`tests/hook-input.test.ts`): the two new hooks were missing.

The first three were written and made to pass first; the next seven were written together, then built. `SessionEnd.json` in the fixtures is shaped from the docs, for 09 to record. Not tried in a live chat, since that would change the real flag.
