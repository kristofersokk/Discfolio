# 44: Retro findings: focus, design coverage and waiting

Status: ready-for-agent

## Problem Statement

The retro of the run that built epics 38, 39 and 40 on 2026-12-27 and 2026-12-28 read the logs of the session and its 30 subagents and found these gaps:

- **The rules ask the user to push.** [Landing an epic](../../conventions/coordinator.md#landing-an-epic) makes agents ask for a push and then wait for CI. The user has said several times that local checks are enough.
- **A pending button loses the keyboard focus.** The shared `Button` disables itself while pending, and the browser drops the focus of a disabled button. This came up in 40/03, 39/09, 40/18 and the review of epic 40, and each fix was local.
- **A removed assertion went unmentioned.** 40/16 removed the assertion that guarded the focus of the row actions, and the focus broke. The ticket's Answer did not say so; the epic review caught it.
- **Design rounds missed places and sizes.** 39/01 missed the collection dialog and 40/01 the 104 px cover. 40/07 changed the layout at tablet width without a round, and 40/16 had to replace the result.
- **Agents wait in polling loops.** 108 tool calls took over 150 seconds, most of them loops around a full check that had moved to the background.
- **`npm run shot` cannot reach some states.** It cannot make a request fail, press a key or change an API answer, so four tickets used scripts of their own. In Git Bash, `--url /albums/…` becomes a Windows path unless `MSYS_NO_PATHCONV=1` is set.
- **Resolving an epic leaves the epic map incomplete.** `npm run status -- NN resolved` does not add the epic's open follow-ups, so `status:check` refuses the commit until `--sync` runs.
- **Tickets relied on unchecked claims about outside services.** 40/10 assumed that Commons sends a licence link for `PDM-owner`. It never does, which led to 40/12.
- **A Linux test run that is stopped by force leaves its folders in WSL.** Its script is ended before it can clean up.

## Solution

- An epic is done when the local checks pass. Agents do not ask for a push or wait for CI.
- A pending `Button` keeps the focus, in the shared component.
- An Answer names each assertion that was removed or weakened, and the reviewer looks for unnamed ones.
- A design ticket lists every place, width and long-text case first, and its sheet shows them all.
- One command waits for a test run or check and prints only its result.
- `npm run shot` can fail or answer a request and press keys, and takes a path as `--url` in Git Bash.
- Resolving an epic adds its follow-up rows.
- A claim about an outside service in a ticket is checked against a real answer, or marked as unverified.
- A Linux test run removes what a stopped one left.

## User Stories

1. As the user, I want an epic to be done when the local checks pass, so that I am not asked to push.
2. As a keyboard user, I want the focus to stay on a button while it loads, so that I can go on from where I was.
3. As the user, I want to know when a test stops guarding something, so that a regression is not hidden.
4. As the user, I want one design round to show every place it changes, so that I decide once.
5. As an implementer, I want one command that waits for a check, so that waiting costs few calls.
6. As a prototype agent, I want to take pictures of failed requests and keyboard states with one command, so that I do not write a script for each.
7. As a coordinator, I want the epic map complete when I resolve an epic, so that the commit is not refused.
8. As an implementer, I want the facts in a ticket to be true, so that I do not build on a wrong one.

## Implementation Decisions

- 01: `npm run ci:status` stays, for when the user asks about CI.
- 02: The fix is in the shared component, not in each caller. Base UI's `Button` has `focusableWhenDisabled` for this. Buttons that disappear are not covered and keep their own handling; "Load more" on the Search page gets one.
- 03, 04 and 08 change only conventions, because they are judgement calls that no check can make.
- 05: One wait cannot outlast the limit of about 180 seconds on a subagent's foreground command, so the command returns before that and says whether to run it again.
- 07: The rows are the ones `--sync` writes, from the same code.
- 09: The next run cleans up, because a script that is ended by force cannot.

## Testing Decisions

- 02 is tested in a browser with the keyboard, for a request that succeeds and one that fails.
- 05, 06 and 07 are tested through their scripts, as the existing tests of `scripts/` do.
- 09 is checked by hand in WSL, as the script has no automated test.
- 01, 03, 04 and 08 change docs only.

## Out of Scope

- Splitting the largest source files, which is [epic 45](../45-split-the-largest-source-files/spec.md).
- The CI workflow itself.
- A written way to pause a run, and clashes between follow-up numbers: the run managed without a rule for either.

## Further Notes

- Written from the retro on 2026-12-28 with the user's approval of all its findings.
- The follow-up triage on 2026-12-28 added 09, which replaces [38/08](../38-retro-findings-linux-tests-test-queue-and-design-rounds/issues/08-clean-up-linux-tests-that-were-stopped-by-force.md), and extended 02, which replaces [39/09](../39-catalog-follow-ups/issues/09-keep-the-focus-when-a-dialog-save-fails.md) and [40/18](../40-interface-and-image-follow-ups/issues/18-keep-the-focus-on-the-search-page-buttons.md).
