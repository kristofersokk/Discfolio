# 08: Move whole-Edition Copies with their kind

**Type:** implementation

**What to build:** The decision for [11/05](../../11-derived-editions/issues/05-tell-apart-a-kept-emptied-edition.md). A whole-Edition Copy or wish (see the glossary) of a Standard or Unknown edition follows its kind: when its Edition is left without Releases, or loses its kind, and another Edition holds that kind, derivation moves the Copy or wish there and removes the emptied Edition. A Copy or wish that names a Release stays with that Release's Edition; an Edition kept only by such Copies and wishes shows a note that its Releases are no longer listed. An Album never shows two Editions with the same name. Resolve 11/05 with this ticket.

**Blocked by:** 07

**Status:** ready-for-agent

- [ ] Tests for both cases in 11/05: two of a kind, and a whole-Edition Copy whose Standard group becomes Unknown.
- [ ] A test that a Copy naming a vanished Release keeps its Edition with the note.
- [ ] 11/05 is resolved.
