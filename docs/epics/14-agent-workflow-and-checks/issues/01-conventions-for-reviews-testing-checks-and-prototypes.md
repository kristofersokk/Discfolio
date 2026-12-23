# 01: Conventions for reviews, testing, checks and prototypes

**Type:** implementation

**What to build:** One review rule and four new convention lines, from the retros.

**Blocked by:** None

**Status:** resolved

- [x] `docs/agents/issue-tracker.md` step 3 no longer asks for a review per ticket; it points to the conventions' one combined reviewer per epic.
- [x] Testing: UI tickets test through browser tests that hold API responses; logic tickets test the module's exported functions.
- [x] Review fixes: when a fix changes what the user sees, the coordinating agent runs a two-option design round before the fix agent builds it. Choices with one sensible answer, such as accessible names, stay with the fix agent.
- [x] Checks: run `npm run check` in the background, since the test step can take over 10 minutes; after a small fix, rerun only the failing test file before the full run.
- [x] Design rounds: small visual variants (icons, colours, spacing) are prototyped by injecting them into the running demo instead of editing source.

## Answer

- `docs/agents/issue-tracker.md` drops the per-issue review step and points
  to the conventions' one combined reviewer per epic.
- `docs/conventions.md` gains: the per-epic review rule, the design round for
  review fixes that change what the user sees, running `npm run check` in the
  background and rerunning only the failing test file after a small fix
  (Agent workflow), the UI/logic testing rule (Testing), and prototyping small
  visual variants by injecting them into the running demo (design rounds).
