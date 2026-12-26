# Recorded hook input

JSON that Claude Code sends on stdin to the hooks in `.claude/settings.json`,
one file per event and matcher (`<Event>.<matcher>.json`). Tests feed these to
`scripts/attention-signal.mjs`, `scripts/branch-guard.mjs` and
`scripts/full-check-guard.mjs` (`tests/hook-input.test.ts`), and fail when a hook in the settings has no
fixture. Session ids, prompt ids, tool-use ids, user names and paths are
replaced by placeholders; field names and structure are as recorded.

## Recorded

Recorded with a headless `claude -p` session (Claude Code 2.1.353, Windows)
whose settings wired a recorder script to the same events and matchers:

- `PreToolUse.Bash.json`
- `PreToolUse.PowerShell.json`
- `SessionStart.startup.json`
- `Stop.json`

Recorded the same way (Claude Code 2.1.358), with the call's
`run_in_background` set; `<Event>.<matcher>.background.json`:

- `PreToolUse.Bash.background.json`
- `PreToolUse.PowerShell.background.json`

## Documented, not recorded

Shaped from Claude Code's hook documentation, because the event does not fire
in a headless session (no permission prompt; `AskUserQuestion` is not
available; no `/clear`). Record them in an interactive session (ticket
25/08) and replace the files:

- `Notification.permission_prompt.json`
- `PreToolUse.AskUserQuestion.json`
- `SessionStart.clear.json`
