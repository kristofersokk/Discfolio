# 04: Do not repeat the full check for docs

**Type:** implementation

**What to build:** When `main` moved only by Markdown files since an epic's last full check, merging it into the integration branch needs the quick check, which the merge commit's hook runs, and no new full check. Docs only: [Several epics at a time](../../../conventions/coordinator.md#several-epics-at-a-time) and [Check levels](../../../conventions/implementer.md#check-levels). See the [spec](../spec.md).

**Blocked by:** None

**Status:** ready-for-agent

- [ ] The rule covers any commit whose changed files are all Markdown, and replaces the exception for `docs/ideas.md` alone. It is written in one place, and others link to it.
- [ ] It names the command that shows whether `main` moved only by Markdown.
- [ ] It was checked that no test outside the quick check reads the repository's own Markdown files, or the rule names those that do.
