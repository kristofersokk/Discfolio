# 07: Remove unreferenced Editions in one statement

**Type:** implementation

**What to build:** The fix for [11/12](../../11-derived-editions/issues/12-keep-derivation-from-removing-an-edition-being-saved.md). `deriveEditions` removes Editions without Releases that no Copy or wish references with one delete that checks for references in the same statement (`not exists`), so a selection saved in another request between loading and removing keeps its Edition instead of failing the `restrict` foreign key. Resolve 11/12 with this ticket.

**Blocked by:** None

**Status:** ready-for-agent

- [ ] A test adds a Copy to an empty Edition after derivation loads, and derivation keeps the Edition without an error.
- [ ] 11/12 is resolved.
