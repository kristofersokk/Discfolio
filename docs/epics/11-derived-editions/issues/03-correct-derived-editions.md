# 03: Correct derived Editions: move a Release, rename an Edition, undo

**Type:** implementation

**What to build:** A collector can move a Release into a different Edition (including out of the Unknown edition) and rename an Edition. These corrections are stored separately from derived values, are applied after every derivation and win over it, and can be removed to go back to the derived result.

**Blocked by:** 02: Name and order derived Editions.

**Status:** ready-for-agent

- [ ] Store a Release-move correction per Release MBID and a rename correction per Edition (ADR 0002).
- [ ] Apply corrections after derivation on every refresh; removing a correction restores the derived result.
- [ ] Album page controls to move a Release, rename an Edition and undo each correction.
- [ ] Route tests: a moved Release and a renamed Edition survive a refresh, and undoing them restores the derived result; a Copy naming a moved Release follows it.
- [ ] A browser test covers moving a Release and renaming an Edition.
