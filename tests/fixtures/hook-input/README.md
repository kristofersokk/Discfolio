# Recorded hook input

JSON that Claude Code sends on stdin to the hooks in `.claude/settings.json`,
one file per event and matcher (`<Event>.<matcher>.json`). Tests feed these to
`scripts/attention-signal.mjs` and `scripts/branch-guard.mjs`
(`tests/hook-input.test.ts`), and fail when a hook in the settings has no
fixture.

Every file is recorded input. Personal values (session ids, prompt ids,
tool-use ids, scratchpad ids, user names and paths) are replaced by
placeholders, the same one wherever a value repeats; field names and structure
are as recorded, and only the whitespace is reformatted.

## Where they come from

One interactive terminal session (Claude Code 2.1.358, Windows), in this order:

- `SessionStart.startup.json`
- `PreToolUse.AskUserQuestion.json`
- `PreToolUse.Bash.json`
- `Notification.permission_prompt.json`: it fires after about 6 seconds
  without a key press, and its message does not name the tool.
- `Stop.json`
- `SessionEnd.clear.json`: `/clear` ends the session under its old id.
- `SessionStart.clear.json`: the chat goes on under a new id.
- `SessionEnd.json`: from `/exit` (`prompt_input_exit`).

`PreToolUse.PowerShell.json` is from a headless `claude -p` session (Claude Code
2.1.353, Windows).

`PreToolUse.Bash.subagent.json` is the call of a subagent, from a headless
`claude -p` session (Claude Code 2.1.358, Windows) whose shell was in a worktree.
It has an `agent_id` and an `agent_type`, which the calls of the main session in
the same recording lacked; `session_id` and `prompt_id` are the main session's.

## Recording again

Run `node scripts/record-hook-input.mjs` in a terminal, answer the question,
wait 10 seconds at the permission prompt before answering it, then type
`/clear` and `/exit`. It saves the input unscrubbed under `.scratch/hook-input/`
and lists what is missing. Replace the personal values before copying a file
here.
