# 01: Show that new tests failed first

**Type:** implementation

**What to build:** A code ticket shows that its tests were written first. In epic 31 four of the six agents on code tickets never loaded the `tdd` skill, and two reported writing the tests and the script in one step. See the [spec](../spec.md).

**Blocked by:** None

**Status:** resolved

- [x] Step 3 of [Building a ticket](../../../conventions/implementer.md#building-a-ticket) is done when every new or changed behavior has a test that was seen failing for the expected reason.
- [x] The step that writes the Answer asks for those tests and their failure in a line or two. Docs-only tickets and changes to tests alone are exempt.
- [x] The [reviewer conventions](../../../conventions/reviewer.md) ask the reviewer to report a code ticket whose Answer lacks this.

## Answer

Step 3 of Building a ticket is done only when every new or changed behavior has
a test that was seen failing for the expected reason, step 7 asks a code
ticket's Answer for those tests and their failure, and the reviewer reports an
Answer that lacks them.
