# 16: Notice Releases that an Album no longer has

**Type:** follow-up

Found while building [08](./08-move-whole-edition-copies-with-their-kind.md).
Its note, "Its Releases are no longer listed.", shows for an Edition that has
no Releases while a Copy or wish names a Release that the Album no longer has.
Nothing in the app brings an Album into that state yet, so outside the demo the
note does not show:

- **A Release that MusicBrainz removes** stays in `catalog_releases`, in its
  Edition and in the Releases list. Discovery and refresh only add and update
  Releases; they never compare the stored ones with the listed ones.
- **A Release that MusicBrainz moves to another Release Group** fails there.
  When both Albums are saved, discovering or refreshing the new one inserts a
  Release that is stored under the old one, and fails with
  `UNIQUE constraint failed: catalog_releases.id` (reproduced in a throwaway
  test). Discovery of that Album cannot finish.

**Blocked by:** 08

**Status:** needs-triage

- [ ] Decide what happens to a stored Release that a complete discovery no
      longer lists. Noticing it takes a stored mark across pages, so a schema
      change. If a Copy names it, the Releases list is the only place that
      shows which Release is owned, so hiding it there loses that.
- [ ] Move a Release to the Album that lists it now instead of failing; Copies
      and wishes that name it then keep their old Edition with the note.
