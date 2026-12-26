# 06: Give small docs tickets to one subagent

**Type:** implementation

**What to build:** An epic's small docs tickets go to one subagent. In epic 31 one agent did six of them for about 92,000 tokens, while agents with a single ticket used 90,000 to 128,000 each. See the [spec](../spec.md).

**Blocked by:** None

**Status:** ready-for-agent

- [ ] [Subagents](../../../conventions/coordinator.md#subagents) says that one subagent takes all of an epic's small, unblocked docs-only tickets in a row on one branch, as the exception to a fresh subagent for each unrelated ticket.
- [ ] It says that each ticket keeps its own claim, commit and Answer, and that the quick check runs once at the end.
