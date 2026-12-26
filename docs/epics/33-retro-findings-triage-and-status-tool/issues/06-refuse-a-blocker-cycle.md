# 06: Refuse a blocker cycle

**Type:** implementation

**What to build:** `npm run status -- NN --blocked-by` refuses blockers that would make epics wait for each other, and names the cycle.

**Blocked by:** None

**Status:** needs-triage

Found in the review of epic 33. `setBlockers` in `scripts/epic-status.mjs` refuses only an epic that blocks itself. While 27 is blocked by 26, `npm run status -- 26 --blocked-by 27` is accepted, after which neither epic can become ready.

Suggested fix: before writing, follow the blockers in the epic map from each new one, and refuse when they lead back to the epic, with the cycle in the message, such as `26 → 27 → 26`.
