# 26: Tooling and test hardening

Status: resolved

## Problem Statement

Reviews of epics 16, 17, 18 and 25 left gaps in the agent tooling and the tests:

- **Tests.** Some browser tests count every skeleton on the page, so cover art that loads on its own schedule can make them flaky. A failing `start-detached` test can leave its detached sleeper running.
- **Shot and demo scripts.** `npm run shot` waits the full 180 seconds when the demo crashes on start. A `--click` that loads a new page shows the Next.js dev indicator again. Recipe values skip the checks that the matching flags get.
- **Alert mode.** It is one flag for the whole repository, so a new chat or a `/clear` anywhere turns it off for every chat.
- **Hook fixtures.** Three hook inputs in the fixtures were taken from the docs, not recorded from a real session.
- **Demo artwork.** Downloads share one temp file name, fetch covers that are missing at the source again on every start, and have no size limit.
- **Mock search and demo page tests.** The mock Album search misreads escaped parentheses, and the demo page test finds elements by their position in the markup.
- **Button lint.** The rule still lets `role='button'` and `<input>` buttons through.

## Solution

Fix each gap where it lives:

- Scope the skeleton checks to the region being tested.
- Have `shot` notice a demo that died on start, keep the dev indicator hidden on every page, and check recipe values the same way as flags.
- Make alert mode per session: each chat turns alerts on and off for itself, and starting or clearing a chat resets only that chat.
- Record the remaining hook inputs in an interactive session.
- Give demo artwork downloads unique temp names, retry missing covers once a week, and cap each download at 5 MiB.
- Parse escaped parentheses in the mock search, find demo page elements by `data-slot` hooks, and lint the remaining raw button forms.

## User Stories

1. As a developer, I want browser tests that do not depend on when cover art finishes loading, so that they do not flake.
2. As an agent, I want `npm run shot` to fail within seconds when the demo crashes on start, naming the cause, so that I do not wait three minutes.
3. As the user, I want shot crops free of the dev indicator after a click navigates, so that screenshots show only the app.
4. As an agent, I want a bad recipe value to fail with the same message as the matching flag, so that the error is clear.
5. Moved to epic 34.
6. Moved to epic 31.
7. As the user, I want each chat to keep its own alert mode, so that a second chat, a worktree session or a `/clear` elsewhere never silences the chat I am waiting on.
8. As a developer, I want every hook fixture recorded from a real session, so that the hooks are tested against what Claude Code really sends.
9. As an agent, I want two demos started from the same checkout to download artwork without breaking each other's files, so that covers are not lost.
10. As the user, I want covers that are missing at the source retried about once a week instead of on every start, so that the demo starts quietly.
11. As the user, I want demo covers over 5 MiB refused when they are downloaded, so that the demo never serves a cover the app rejects.
12. As a developer, I want the mock Album search to read the queries the real search builds, including escaped parentheses, so that the demo matches the app.
13. As a developer, I want the demo page tests to find elements by role or `data-slot`, so that they follow the testing conventions.
14. As a developer, I want `role='button'` elements and `<input>` buttons outside `src/components/` to fail lint, so that buttons always come from the shared Button.

## Implementation Decisions

- 01: The browser tests' "no skeletons left" checks count only `[data-slot="skeleton"]` inside the loading region they test, or hold the artwork responses, as 16/04 did (16/12).
- 02: `npm run shot` fails within seconds when no demo process is running and the demo record never appears, or when the demo writes a failure record; the message names the cause (16/13).
- 03: The `start-detached` test always stops its sleeper: `finally` waits briefly for `pid.txt`, or the sleeper exits on its own after a short time (16/14).
- 04: Moved to 34/01.
- 05: `scripts/shot.mjs` adds the style that hides the dev indicator with `page.addInitScript`, so every page the shot browser loads gets it (16/16).
- 06: `parseShotArgs` runs a recipe's `widths`, `height` and `timeout` through the same checks as the flags (16/17).
- 07: Moved to 31/06.
- 08: Alert mode is per session:
    - The flag becomes a list of session ids, each with the time it was added.
    - A PreToolUse hook on Bash and PowerShell sees `npm run alerts -- on` or `off` and adds or removes the calling session's `session_id`. It reads the command text the same way as the branch guard, through `scripts/shell-commands.mjs`.
    - The Stop, Notification and AskUserQuestion hooks signal only for sessions in the list.
    - SessionStart `startup` or `clear` removes only that session's own entry, and so does a new SessionEnd hook. Entries older than 7 days are dropped on every hook run.
    - `npm run alerts -- off --all` clears every session.
    - Subagents run in their parent's session, so the coordinator's alerts still cover them.
    - Each `alert-hook.log` line names the session it applies to.
    - The alert-mode parts of `docs/conventions/always.md` and `coordinator.md` are rewritten to match (25/09).
- 09: A recorder script, wired to the same events and matchers as `.claude/settings.json`, records the inputs for `Notification.permission_prompt`, `PreToolUse.AskUserQuestion` and `SessionStart.clear`. These replace the fixtures in `tests/fixtures/hook-input/` that were taken from the docs. Personal values are scrubbed, any hook the real input breaks is fixed, and the README beside the fixtures is updated. The agent builds the recorder and hands the user a short list of steps to run in an interactive session; this is the only step that needs the user (25/08).
- 10: `scripts/demo-artwork.mjs` writes each download to a unique temp file (`${path}.${process.pid}.${random}.part`) and deletes stale `.part` files when a run starts. A dated `missing.json` remembers 404s, and each one is retried 7 days after it was last tried (17/05).
- 11: Demo artwork downloads check `content-length` and stream the body with the app's 5 MiB cap (`MAX_IMAGE_BYTES`), counting anything larger as failed (17/06).
- 12: The mock Album search in `src/demo-mode/fixtures.ts` allows `\\.` inside OR-groups and field values (`\(((?:\\.|[^()\\])*\sOR\s(?:\\.|[^()\\])*)\)`) (17/07).
- 13: The demo page's cards and descriptions get `data-slot='demo-card'` and `data-slot='demo-card-description'`, and `tests/demo-page-browser.app.test.ts` finds them by those hooks. Ticket 17/03's Answer is reworded to say that the cards are local to the page, not shared components (17/08).
- 14: `discfolio/no-raw-buttons` also fails `role='button'` and `<input type='submit'>` or `<input type='button'>` outside `src/components/`. A button class held in a variable and a spread are not caught, because catching them needs scope tracking and they have not been seen in the code (18/12).
- 15: The branch guard test keeps its backslash path for Windows only. The overflow of the Artist results at 320px is reproduced on Linux first, and fixed in the page or in the test, wherever its cause is. Added on 2026-12-26, after CI runs on `main` had failed since 14:22 that day.

## Testing Decisions

- Each script change is tested through the script's exported functions with fixtures, as the existing `tests/branch-guard.test.ts`, `tests/start-detached.test.ts`, `tests/demo-artwork.test.ts` and `tests/attention-signal.test.ts` do.
- 08 gets tests for two sessions, where one turns alerts on, the other starts or clears, and the first still gets its signal; for `off` and `off --all`; and for dropping entries older than 7 days.
- 12 gets a unit test of `searchPreviewReleaseGroups` with the exact strings `searchAlbums` builds, including the `artist` and `album` fields.
- 14 adds a fixture for each new form to `tests/no-raw-buttons-lint.test.ts`.

## Out of Scope

- A unit test of the Button press guard (18/10, won't fix: browser tests cover it, and the test runner has no DOM environment).

## Further Notes

Decided in the follow-up triage grilling on 2026-12-26. Replaces follow-ups 16/12–16/17, 25/07–25/09, 17/05–17/08 and 18/12; the follow-ups were resolved at triage. The retro on 2026-12-26 added 25/11's removal retry to 07 and resolved 25/11. 02, 05 and 06 all change `scripts/shot.mjs`, 10 and 11 both change `scripts/demo-artwork.mjs`, and 09 records the hooks that 08 adds, so those run in order. Runs after epic 19, so that 19's in-progress work is not interrupted.

The retro of epics 29 and 30 on 2026-12-26 moved 04 to [34/01](../34-retro-findings-one-check-and-agent-conventions/issues/01-run-the-full-check-on-every-ticket.md) and 07 to [31/06](../31-retro-findings-hooks-maps-and-shells/issues/06-finish-worktree-clean-on-windows.md).

## Comments

### Review, 2026-12-26

Fixed:

- **The alert list** (08) is replaced by renaming a finished file over it, with retries while Windows refuses that because another hook has it open. Before, a hook that read the list in the middle of a write found it empty and deleted it, which turned alerts off for every chat. An empty list is now left alone, and the log says so when a change could not be written.
- **A second `npm run shot`** (02), started before the first one's demo has recorded itself, waits for that demo. On Windows the first demo's `cmd` locks `.scratch/demo.log`, so the second `cmd` ended without starting a demo, and the shot failed. The shot now goes on looking for the record, for up to 15 seconds, as long as the log is locked; a demo that crashes leaves it unlocked and still fails the shot at once.
- **The recorded hook input** (09) of a PowerShell call, a `startup` and an `/exit` is now run through the attention signal in `tests/hook-input.test.ts`.
- **The comment** above `downloadDemoArtwork` (10) is rewrapped.

Recorded for triage:

- [17](./issues/17-start-only-one-demo-at-a-time.md): two demos started at nearly the same time can both run.
