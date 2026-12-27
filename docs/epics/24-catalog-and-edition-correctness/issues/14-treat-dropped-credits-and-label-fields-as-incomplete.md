# 14: Treat dropped credits and label fields as incomplete

**Type:** follow-up

Found while implementing
[06](./06-treat-dropped-list-items-as-incomplete.md), which covers lists that
lost whole items. Two other losses in a MusicBrainz answer still pass as
complete:

- **Artist credits.** `getAlbumForRefresh` compares the parsed credits with the
  parsed `artist-credit` list, not with what MusicBrainz sent. A credit that
  parsing dropped leaves a shorter list that counts as complete and can replace
  the Album's stored credits.
- **Fields of labels and release events.** An invalid optional value inside an
  item, such as the label's ID or the event's area, becomes unknown while the
  item stays. The list then counts as complete and can replace a stored list
  that has the value. `droppedFields` tells which fields were lost.

**Blocked by:** 06

**Status:** needs-triage

- [ ] Decide whether each should keep the stored list and mark the refresh
      incomplete.
