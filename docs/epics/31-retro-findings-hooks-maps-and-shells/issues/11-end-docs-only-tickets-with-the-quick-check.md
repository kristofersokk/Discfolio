# 11: End docs-only tickets with the quick check

**Type:** implementation

**What to build:** A ticket that changes only Markdown files ends with the quick check instead of the full one. In epic 34 a ticket of a few documentation lines (34/05) ran the whole test suite. The full check on the integration branch before the epic is merged still covers these changes. The user decided this on 2026-12-26; it narrows the rule of [34/01](../../34-retro-findings-one-check-and-agent-conventions/issues/01-run-the-full-check-on-every-ticket.md). See the [spec](../spec.md).

**Blocked by:** 07, 08

**Status:** ready-for-agent

- [ ] [Check levels](../../../conventions/implementer.md#check-levels) and step 6 of Building a ticket say that a ticket whose whole diff against the integration branch is Markdown files ends with the quick check, after merging the integration branch. Any other file in the diff means the full check.
- [ ] The rule that the integration branch passes a full check before the epic is merged is unchanged, and says that a docs-only ticket's quick check does not count as that check.
