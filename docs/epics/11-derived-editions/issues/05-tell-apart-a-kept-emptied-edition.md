# 05: Tell apart an emptied Edition that a Copy or wish keeps

**Type:** follow-up

Found while building [01](./01-derive-editions-from-tracklists.md) and in its
code review. Derivation keeps each Edition's identity by shared Releases
(ADR 0005). A group that shares none takes a stored Edition of its kind, or
else one without Releases, so the usual cases end with one Edition of each
kind. Two cases remain:

- **Two of a kind.** An emptied Edition is kept, with its `kind`, while a
  Copy or wish references it. If its Releases leave MusicBrainz, or all move
  to an Edition of the other kind, and another Edition takes its kind by
  shared Releases, the album page, the collection editors and the Library
  list two Editions named "Standard edition" (or "Unknown edition"), one of
  them without Releases.
- **A whole-Edition Copy changes kind.** When the Standard tracklist changes,
  for example because a page of first discovery or a later refresh brings an
  earlier Official Release with another tracklist, the old Standard group
  becomes part of the Unknown group and keeps its Edition, as the identity
  rule says. A Copy or wish saved for "Standard edition" without naming a
  Release then shows as "Unknown edition", without telling the collector.

**Blocked by:** None.

**Status:** needs-triage

- [ ] Decide how a kept, emptied Edition is named and shown, such as a
      distinct name, a note that its Releases moved, or moving its Copies and
      wishes to the current Edition of the same kind. Ticket
      [02](./02-name-and-order-derived-editions.md) names Editions and may
      settle it.
- [ ] Decide whether a whole-Edition Copy or wish should keep its Edition's
      kind when the Standard tracklist changes, or whether the collector is
      told that it moved.

## Comments

- 2026-12-25: Decided in the follow-up triage; replaced by [24/08](../../24-catalog-and-edition-correctness/issues/08-move-whole-edition-copies-with-their-kind.md), which resolves this issue.
