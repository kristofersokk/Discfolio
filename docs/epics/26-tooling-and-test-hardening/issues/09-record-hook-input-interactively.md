# 09: Record the remaining hook input in an interactive session

**Type:** implementation

**What to build:** The work of [25/08](../../25-agent-session-reliability/issues/08-record-hook-input-interactively.md). Build a recorder script wired to the same events and matchers as `.claude/settings.json` (including 08's new hooks). Hand the user a short list of steps to run in an interactive session that trigger `Notification.permission_prompt`, `PreToolUse.AskUserQuestion` and `SessionStart.clear`; this is the only step that needs the user. Replace the fixtures in `tests/fixtures/hook-input/` that were taken from the docs with the recorded input, scrub personal values, fix any hook the real input breaks, and update the README beside the fixtures.

**Blocked by:** 08

**Status:** resolved

- [x] Every fixture in `tests/fixtures/hook-input/` is recorded input with personal values scrubbed, and the README says so.
- [x] The hook tests pass against the recorded input.

## Answer

Every file in `tests/fixtures/hook-input/` is now recorded input with personal values replaced by placeholders, and the README says where each comes from. All but `PreToolUse.PowerShell.json`, which 25/06 recorded headlessly, come from one interactive terminal session (Claude Code 2.1.358, Windows). `SessionEnd.clear.json` is new, beside `SessionEnd.json` from `/exit`.

- **The recorder.** `node scripts/record-hook-input.mjs` starts Claude Code with extra settings that wire a recorder to the events and matchers of `.claude/settings.json`, beside the project's own hooks. It saves the input under `.scratch/hook-input/` and lists what is missing. The README has the steps for recording again.
- **`/clear` changes the `session_id`.** `SessionEnd` with reason `clear` carries the old id, and `SessionStart` with source `clear` then carries a new one. The alert reset works because of the `SessionEnd` hook from 08: it removes the old id, and the new id was never on the list. If the id had stayed the same, either hook would have removed it. With a changed id, the `SessionStart` hook alone would leave the old entry on the list for up to 7 days; no signal would come from it unless that old chat was resumed.
- **No hook broke on the real input.** The permission prompt's real message is `Claude needs your permission`, without the tool's name that the docs-shaped fixture had, so the signal's text does not name the tool either.
- **Not tried live.** The session was recorded with alert mode off. That a `/clear` turns it off is tested by feeding the recorded input to the hook.

Tests seen failing first:

- `tests/record-hook-input.test.ts`: its four tests were written together and failed as one file, because `scripts/record-hook-input.mjs` did not exist (`ERR_MODULE_NOT_FOUND`).
- `attention signal reads the reason from each fixture it is wired to`: the docs-shaped fixture still said `Claude needs your permission to use Bash`.
- `a recorded /clear turns alerts off for the chat, which goes on under a new id`: `SessionEnd.clear.json` did not exist (`ENOENT`).
- `the fixtures hold placeholders instead of personal values`: passed at first, then failed on all five patterns with an unscrubbed recording put in the folder for a moment.
