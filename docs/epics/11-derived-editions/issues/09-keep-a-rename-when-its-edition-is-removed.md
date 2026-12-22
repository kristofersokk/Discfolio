# 09: Keep a rename when its Edition is removed

**Type:** follow-up

Found while building [03](./03-correct-derived-editions.md). A rename is
stored on its Edition (`corrected_name`). When a refresh or a Release move
leaves the Edition with no Releases and no Copy or wish references it, the
Edition is removed, and the rename goes with it. If its Releases later come
back, for example after a move is undone or MusicBrainz restores a Release,
a new Edition gets the derived name and the collector's name is lost.

**Blocked by:** None.

**Status:** needs-triage

- [ ] Decide whether a rename should outlive its Edition, for example by
      keeping a renamed Edition while it is empty, or by storing renames
      by the Releases or tracklist they belong to, or whether losing it is
      acceptable.
