# 01: Share the alert-mode flag across worktrees

**Type:** implementation

**What to build:** `scripts/attention-signal.mjs` keeps its alert-mode flag in the repository's shared git folder (`git rev-parse --git-common-dir`) instead of beside the script, so `npm run alerts -- on` in the main folder also covers a hook that runs from a worktree's copy. Add to the conventions' worktree rule: the coordinating agent keeps its working directory in the main folder and reaches worktrees with `git -C` and absolute paths given to subagents.

**Blocked by:** None

**Status:** ready-for-agent

- [ ] Alert mode turned on in the main folder is on for the hook run from a worktree, and off again after `--reset`; tested as a module.
- [ ] The conventions have the working-directory rule.
