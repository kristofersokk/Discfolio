# 03: Correct derived Editions: move a Release, rename an Edition, undo

**Type:** implementation

**What to build:** A collector can move a Release into a different Edition (including out of the Unknown edition) and rename an Edition. These corrections are stored separately from derived values, are applied after every derivation and win over it, and can be removed to go back to the derived result.

**Blocked by:** 02: Name and order derived Editions.

**Status:** claimed

- [x] Store a Release-move correction per Release MBID and a rename correction per Edition (ADR 0002).
- [x] Apply corrections after derivation on every refresh; removing a correction restores the derived result.
- [ ] Album page controls to move a Release, rename an Edition and undo each correction.
- [x] Route tests: a moved Release and a renamed Edition survive a refresh, and undoing them restores the derived result; a Copy naming a moved Release follows it.
- [ ] A browser test covers moving a Release and renaming an Edition.

## Comments

- Data and routes are built (branch `ticket/11-03`): an Edition's
  `corrected_name` and a `release_moves` row per Release MBID, applied in
  `deriveEditions`. `PUT`/`DELETE /api/albums/{id}/releases/{releaseId}/edition`
  moves a Release or undoes the move; `PUT`/`DELETE /api/albums/{id}/editions/{editionId}`
  renames an Edition or undoes the rename. Both return the Editions, each
  with its `derivedName` and `movedReleaseIds`.
- The Album page controls wait for the user's choice between three
  TEMPORARY candidates, switched with `?correctionView=a|b|c`: A, actions
  in the "⋯" menus with dialogs; B, inline editing (the Edition chip is a
  move menu, a pencil renames in place, Undo beside the corrected value);
  C, an "Edit Editions" mode with name fields and an Edition select per
  Release. The browser test follows the chosen design.
