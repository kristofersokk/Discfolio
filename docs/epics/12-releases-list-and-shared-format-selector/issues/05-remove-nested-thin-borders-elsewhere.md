# 05: Remove nested thin borders elsewhere in the app

**Type:** follow-up

The user dislikes a thin-bordered item inside a thin-bordered container (a
frame within a frame) and wants the pattern gone from the whole app over time.
The conventions now forbid it in new UI ("Theme and components"), and
[02](./02-prototype-releases-list-variants.md) and
[03](./03-build-the-grouped-releases-list.md) remove it from the Releases list.
Other places still have it, for example the outlined Edition cards inside the
Album page's sections, and panels and dialogs with outlined content inside
them.

**Blocked by:** None.

**Status:** needs-triage

- [ ] Find every remaining place where a thin-bordered element sits inside a
      thin-bordered container, in demo mode at desktop and mobile widths, and
      list them here with a cropped screenshot each.
- [ ] Decide with the user how to remove the pattern in each place, through
      prototype design rounds, and split the work into tickets where needed.

## Comments

- 2026-12-25: Decided in the follow-up triage; replaced by [23/01](../../23-ui-follow-ups/issues/01-remove-nested-thin-borders.md), which resolves this issue.
