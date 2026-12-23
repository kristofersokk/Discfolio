# 01: Conventions for reviews, testing, checks and prototypes

**Type:** implementation

**What to build:** One review rule and four new convention lines, from the retros.

**Blocked by:** None

**Status:** ready-for-agent

- [ ] `docs/agents/issue-tracker.md` step 3 no longer asks for a review per ticket; it points to the conventions' one combined reviewer per epic.
- [ ] Testing: UI tickets test through browser tests that hold API responses; logic tickets test the module's exported functions.
- [ ] Review fixes: when a fix changes what the user sees, the coordinating agent runs a two-option design round before the fix agent builds it. Choices with one sensible answer, such as accessible names, stay with the fix agent.
- [ ] Checks: run `npm run check` in the background, since the test step can take over 10 minutes; after a small fix, rerun only the failing test file before the full run.
- [ ] Design rounds: small visual variants (icons, colours, spacing) are prototyped by injecting them into the running demo instead of editing source.
