# 06: Check commit subjects

**Type:** implementation

**What to build:** A `commit-msg` hook in `.githooks/` refuses a commit that changes an epic's folder without that epic's number in its subject. One commit claimed three epics without a prefix. See the [spec](../spec.md).

**Blocked by:** None

**Status:** resolved

- [x] When the staged files include `docs/epics/NN-*/`, the subject must start with `NN: ` or `NN/MM: ` for one of those epics, or with a list of epics and ranges that has one of them, such as `28, 30: ` or `21-22, 24: ` (added by the user's decision on 2026-12-27). The message names the expected form.
- [x] A commit that changes no epic folder, and a merge commit, is not checked.
- [x] Tested through an exported function with subjects and file lists.
- [x] [Starting an epic](../../../conventions/coordinator.md#starting-an-epic) says that each epic is claimed in a commit of its own, and [Always](../../../conventions/always.md) mentions the hook in at most one clause.

## Answer

`.githooks/commit-msg` runs `scripts/commit-subject.mjs`, whose `checkSubject(message, files)` decides. It takes the files of the commit itself, so other staged files do not count in `git commit <file>`, and a file moved out of an epic's folder does.

- **Merges** are recognized by `MERGE_HEAD`, not by their subject, so a merge finished with `git commit` after a conflict passes too. `git merge --squash` makes an ordinary commit, which is checked.
- **`git commit --amend`** is checked for what the amendment changes: rewording alone is not checked, because Git does not tell the hook that a commit is an amendment. For the same reason, amending a merge commit with a change to an epic's folder is checked.
- **`fixup!`, `squash!`, `amend!`, `Revert "…"` and `Reapply "…"`** count by the subject inside them, so Git's own subjects work when the original had its number.
- **Lists such as `28, 30: ` and `21-22, 24: `**, used by earlier triage commits, were refused at first, as the spec asked. The user decided on 2026-12-27 that they are accepted when at least one listed epic, with ranges expanded, is one whose folder the commit changes. A single range such as `17-22: ` counts as a list; a ticket number in a list does not.

Tests seen failing first, against a `checkSubject` that accepted everything: in `tests/commit-subject.test.ts` the three with refused subjects ("Claim epics 36, 32 and 24" was accepted), and in `tests/git-hooks.test.ts` the refusal, the partial commit, the moved file and the amendment (Git made the commit, exit 0). The tests for merges, comment lines and commits that change no epic passed from the start, because they show what must stay allowed. For the lists, the test that accepts them failed because "28, 36: …" was refused, and the one that refuses other lists failed because the message did not name the list form. Both files also pass on Linux through `npm run test:linux`.
