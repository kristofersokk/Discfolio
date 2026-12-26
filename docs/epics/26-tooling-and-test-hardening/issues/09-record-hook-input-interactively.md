# 09: Record the remaining hook input in an interactive session

**Type:** implementation

**What to build:** The work of [25/08](../../25-agent-session-reliability/issues/08-record-hook-input-interactively.md). Build a recorder script wired to the same events and matchers as `.claude/settings.json` (including 08's new hooks). Hand the user a short list of steps to run in an interactive session that trigger `Notification.permission_prompt`, `PreToolUse.AskUserQuestion` and `SessionStart.clear`; this is the only step that needs the user. Replace the fixtures in `tests/fixtures/hook-input/` that were taken from the docs with the recorded input, scrub personal values, fix any hook the real input breaks, and update the README beside the fixtures.

**Blocked by:** 08

**Status:** ready-for-agent

- [ ] Every fixture in `tests/fixtures/hook-input/` is recorded input with personal values scrubbed, and the README says so.
- [ ] The hook tests pass against the recorded input.
