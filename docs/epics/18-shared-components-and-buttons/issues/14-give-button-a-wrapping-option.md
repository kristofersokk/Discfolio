# 14: Give Button a wrapping option for the pasted overrides

**Type:** design

**What to build:** `src/app/search/search.tsx` (five places) and `src/app/artists/[id]/discography.tsx` paste the same utility override on a `Button`: `h-auto min-h-9 max-w-full min-w-0 whitespace-normal py-2`. It is a de facto, unapproved "wrapping" size, repeated against the "one concept, one component" rule. Button's own behaviour (`whitespace-nowrap`, fixed `h-9`) cannot replace it without changing how long titles wrap, so the review fix (M5) left it. Decide a Button option (such as `wrap`) in a design round and delete the pasted classes.

**Blocked by:** none

**Status:** resolved

- [ ] The user has approved how a Button wraps long text (an option or size) and it is recorded in this ticket's Answer.
- [ ] The pasted `h-auto min-h-9 … whitespace-normal py-2` overrides are gone from `search.tsx` and `discography.tsx`.

## Comments

- 2026-12-26: Decided in the follow-up triage; replaced by [23/05](../../23-ui-follow-ups/issues/05-give-button-a-wrapping-option.md). Resolved at triage.
