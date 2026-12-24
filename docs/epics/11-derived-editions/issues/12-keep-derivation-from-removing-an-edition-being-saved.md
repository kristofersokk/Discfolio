# 12: Keep derivation from removing an Edition being saved to

**Type:** follow-up

Found in the code review of [03](./03-correct-derived-editions.md).
`deriveEditions` loads the Album's Copies and wishes, then removes each
Edition left without Releases that none of them references. A selection
saved to such an Edition in another request between those two steps
commits first, and the removal then fails on the `restrict` foreign key, so
the discovery page, refresh or correction answers 500.

**Blocked by:** None.

**Status:** needs-triage

- [ ] Decide how to remove only unreferenced Editions safely, for example
      with a delete that checks for references in the same statement, or
      by retrying on a constraint failure.

## Comments

- 2026-12-25: Decided in the follow-up triage; replaced by [24/07](../../24-catalog-and-edition-correctness/issues/07-remove-unreferenced-editions-in-one-statement.md), which resolves this issue.
