# 09: Keep a renamed Edition while empty

**Type:** implementation

**What to build:** The decision for [11/09](../../11-derived-editions/issues/09-keep-a-rename-when-its-edition-is-removed.md). Derivation keeps an Edition with a collector's rename (`corrected_name`) when it is left with no Releases and no Copy or wish, and the Album page, collection editors and Library hide it while it is empty. Derivation reuses it, with the rename, when Releases of its kind come back, for example after a move is undone. Resolve 11/09 with this ticket.

**Blocked by:** 08

**Status:** ready-for-agent

- [ ] A test moves a renamed Edition's only Release away and back, and the rename is kept.
- [ ] The empty renamed Edition is not shown.
- [ ] 11/09 is resolved.
