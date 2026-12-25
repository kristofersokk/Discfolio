# 06: Test hooks against recorded hook input

**Type:** implementation

**What to build:** Record the JSON that Claude Code sends to each hook in `.claude/settings.json` (Stop, Notification, SessionStart, and PreToolUse for AskUserQuestion, Bash and PowerShell) and commit it as test fixtures. Feed the fixtures to `scripts/attention-signal.mjs` and `scripts/branch-guard.mjs` in their tests, so a wrong field name, such as an unchecked `tool_input.command` for PowerShell, fails a test. Add to the reviewer's rules in the conventions: hook scripts are tested against recorded input for every tool and event they match.

**Blocked by:** 01, 02

**Status:** resolved

- [ ] Every hook event and matcher in the settings has a recorded fixture used by a test. Partly met: three fixtures are documented, not recorded (see 08).
- [x] The conventions have the review rule.

## Answer

Fixtures for every hook event and matcher in `.claude/settings.json` are in `tests/fixtures/hook-input/`; `tests/hook-input.test.ts` fails when a settings hook has no fixture, feeds them to `reasonFor` (now exported from `scripts/attention-signal.mjs`) and runs `scripts/branch-guard.mjs` on the Bash and PowerShell ones. Recorded headlessly: Bash, PowerShell, SessionStart startup, Stop. Documented, not recorded (README beside them): Notification permission_prompt, PreToolUse AskUserQuestion, SessionStart clear; recording them is [issue 08](./08-record-hook-input-interactively.md). No hook bugs found. The conventions' reviewer rule covers hook tests.
