# 10: Point every agent to the safe-delete rule

**Type:** implementation

**What to build:** Every agent learns how to write a delete that the safety check accepts, not only implementers. The one refused delete of epic 34 was the reviewer's (`rm -r … $S/*.mjs`), after 34/05 had written the rule, because only the implementer conventions point to it. See the [spec](../spec.md).

**Blocked by:** None

**Status:** resolved

- [x] [Always](../../../conventions/always.md) has one line that says to delete by a literal path or `"${VAR:?}"` and links to [Agent shells](../../../development.md#agent-shells) for the reason.
- [x] The pointer in the implementer conventions is removed, so that the rule has one pointer.

## Answer

Always has the one-line safe-delete rule with a link to Agent shells; the pointer in the implementer conventions is gone.
