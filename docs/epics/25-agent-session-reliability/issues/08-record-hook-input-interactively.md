# 08: Record the remaining hook input in an interactive session

**Type:** implementation

**What to build:** Replace the documented-not-recorded fixtures in `tests/fixtures/hook-input/` (`Notification.permission_prompt`, `PreToolUse.AskUserQuestion`, `SessionStart.clear`) with input recorded in an interactive session, using a recorder script wired to the same events and matchers as `.claude/settings.json`. Scrub personal values, fix any hook the real input breaks, and update the README beside the fixtures.

**Blocked by:** None

**Status:** needs-triage
