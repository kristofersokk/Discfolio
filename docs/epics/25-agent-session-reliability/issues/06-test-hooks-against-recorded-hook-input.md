# 06: Test hooks against recorded hook input

**Type:** implementation

**What to build:** Record the JSON that Claude Code sends to each hook in `.claude/settings.json` (Stop, Notification, SessionStart, and PreToolUse for AskUserQuestion, Bash and PowerShell) and commit it as test fixtures. Feed the fixtures to `scripts/attention-signal.mjs` and `scripts/branch-guard.mjs` in their tests, so a wrong field name, such as an unchecked `tool_input.command` for PowerShell, fails a test. Add to the reviewer's rules in the conventions: hook scripts are tested against recorded input for every tool and event they match.

**Blocked by:** 01, 02

**Status:** ready-for-agent

- [ ] Every hook event and matcher in the settings has a recorded fixture used by a test.
- [ ] The conventions have the review rule.
