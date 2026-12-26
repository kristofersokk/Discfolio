# Recorded hook input

JSON that Claude Code sends on stdin to the hooks in `.claude/settings.json`,
one file per event and matcher (`<Event>.<matcher>.json`). Tests feed these to
`scripts/attention-signal.mjs` and `scripts/branch-guard.mjs`
(`tests/hook-input.test.ts`), and fail when a hook in the settings has no
fixture. Session ids, prompt ids, tool-use ids, user names and paths are
replaced by placeholders; field names and structure are as recorded.

## Recorded

Recorded with a headless `claude -p` session (Claude Code 2.1.353, Windows)
whose settings wired a recorder script to the same events and matchers:

- `PreToolUse.Bash.json`
- `PreToolUse.PowerShell.json`
- `SessionStart.startup.json`
- `Stop.json`

## Documented, not recorded

Shaped from Claude Code's hook documentation: the first three because the event
does not fire in a headless session (no permission prompt; `AskUserQuestion` is
not available; no `/clear`), and `SessionEnd` because its hook is newer than
the recordings. Record them in an interactive session (ticket 26/09) and
replace the files:

- `Notification.permission_prompt.json`
- `PreToolUse.AskUserQuestion.json`
- `SessionStart.clear.json`
- `SessionEnd.json`
