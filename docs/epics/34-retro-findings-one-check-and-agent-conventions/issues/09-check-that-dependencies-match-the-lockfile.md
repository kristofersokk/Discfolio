# 09: Check that installed dependencies match the lockfile

**Type:** implementation

**What to build:** Decide whether the commit and merge hooks
(`.githooks/pre-commit`, which `pre-merge-commit` calls) check that the
installed dependencies match the lockfile. Today they check only that
`node_modules` exists. After a merge that adds a dependency, the quick check
would then probably fail with a type error instead of the message to run
`npm ci`. This has not been tried. Found in the review of epic 34.

**Blocked by:** None

**Status:** needs-triage
