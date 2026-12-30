# 03: Name removed assertions

**Type:** implementation

**What to build:** A ticket says when it stops testing something, and the reviewer checks it. See the [spec](../spec.md).

**Blocked by:** None

**Status:** resolved

- [x] The Resolve step of [Building a ticket](../../../conventions/implementer.md#building-a-ticket) asks the Answer to name each test or assertion that was removed or weakened, with the reason. It also applies to changes to tests alone.
- [x] [Checks only a review makes](../../../conventions/reviewer.md#checks-only-a-review-makes) asks the reviewer to look in the diff for removed or weakened assertions that no Answer names, and to check that what they guarded still works.

## Answer

Step 7 of [Building a ticket](../../../conventions/implementer.md#building-a-ticket) asks for each removed or weakened test or assertion with its reason, also from a ticket that changes tests alone. [Checks only a review makes](../../../conventions/reviewer.md#checks-only-a-review-makes) has the matching check.
