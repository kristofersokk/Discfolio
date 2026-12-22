# 05: Tell apart an emptied Edition that a Copy or wish keeps

**Type:** follow-up

Found while building [01](./01-derive-editions-from-tracklists.md). An
emptied Edition is kept while a Copy or wish references it, and it keeps its
`kind`. When the Standard tracklist changes, for example because MusicBrainz
adds an earlier Official Release with another tracklist, the old Standard
Edition can be emptied and kept while the new Standard group gets a new
Edition. The album page and the collection editors then list two Editions
named "Standard edition", one of them with no Releases. The same can happen
with two Unknown Editions.

A related case: a selection saved before Release discovery has derived any
Edition goes to the Unknown edition, as the dialog offers only that. When
discovery then derives a Standard edition, the Copy or wish stays in the
Unknown edition, which now has no Releases, beside the new Standard edition.

**Blocked by:** None.

**Status:** needs-triage

- [ ] Decide how a kept, emptied Edition is named and shown, such as a
      distinct name, a note that its Releases moved, or moving its Copies and
      wishes to the new Edition of the same kind. Ticket
      [02](./02-name-and-order-derived-editions.md) names Editions and may
      settle it.
