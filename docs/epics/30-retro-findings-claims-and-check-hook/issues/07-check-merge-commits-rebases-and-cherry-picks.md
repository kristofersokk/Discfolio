# 07: Check merge commits, rebases and cherry-picks

**Type:** implementation

**What to build:** Decide whether commits that Git makes without the
pre-commit hook get the quick check too. The hook from
[04](./04-run-the-fast-checks-on-commit-and-in-ci.md) does not run for a merge
commit without conflicts, a rebase or a cherry-pick, so a merge into `main` of
two branches that each pass can still put a failing commit there. A
`pre-merge-commit` hook calling the same script would cover merges. CI and the
check levels catch these today.

**Blocked by:** None

**Status:** needs-triage
