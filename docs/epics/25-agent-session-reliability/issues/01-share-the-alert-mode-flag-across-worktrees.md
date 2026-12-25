# 01: Share the alert-mode flag across worktrees

**Type:** implementation

**What to build:** `scripts/attention-signal.mjs` keeps its alert-mode flag in the repository's shared git folder (`git rev-parse --git-common-dir`) instead of beside the script, so `npm run alerts -- on` in the main folder also covers a hook that runs from a worktree's copy. Add to the conventions' worktree rule: the coordinating agent keeps its working directory in the main folder and reaches worktrees with `git -C` and absolute paths given to subagents.

**Blocked by:** None

**Status:** resolved

- [x] Alert mode turned on in the main folder is on for the hook run from a worktree, and off again after `--reset`; tested as a module.
- [x] The conventions have the working-directory rule.

## Answer

The flag now lives at `<git-common-dir>/alert-mode-on` (`alertFlagPath`, `setAlertMode` exported from `scripts/attention-signal.mjs`), shared by the main folder and all worktrees. Tested in `tests/attention-signal.test.ts` with a real temporary repo and worktree. The working-directory rule is in `docs/conventions.md` under "Agent workflow and token use".
