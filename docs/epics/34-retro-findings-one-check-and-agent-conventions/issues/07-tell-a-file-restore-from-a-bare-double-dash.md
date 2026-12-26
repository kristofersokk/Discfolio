# 07: Tell a file restore from a bare double dash

**Type:** implementation

**What to build:** The branch guard (`scripts/branch-guard.mjs`) blocks
`git checkout main --` and `git checkout -b x --` in the main folder. Both
switch its branch, but `changesBranch` allows them, because it takes any `--`
for a file restore. Only a `--` followed by a path is one. Found in the review
of epic 34.

**Blocked by:** None

**Status:** needs-triage
