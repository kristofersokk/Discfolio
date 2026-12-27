# 19: Refuse a save from an out-of-date Edition dialog

**Type:** follow-up

Found in the review of the epic. A dialog that was open while the Editions were
derived again can put a Copy back on the wrong Edition:

1. The Library dialog is open while discovery runs. The Standard edition E1 has
   a CD Copy.
2. Discovery makes E1 the Unknown edition, and the Copy follows the Standard
   kind to E2 ([08](./08-move-whole-edition-copies-with-their-kind.md)).
3. The collector saves the old draft, which has CD on E1.
   `saveEditionSelections` (`src/library/selections.ts`) deletes the Copy on E2
   and makes a new one on E1, which loses its `dateAdded`.

Nothing stops it: `confirmRemoval` is asked only for more than one removal, and
E1 still exists, so there is no 409. Whole-Edition wishes are saved the same
way. The review confirmed the server's part by running it; the dialog's part was
only read in the code.

**Blocked by:** 08

**Status:** needs-triage

- [ ] Decide on the fix. Suggested: the client sends the IDs and kinds of the
      Editions its draft was made from, and the server answers 409 "Reload and
      try again" when they differ. Cheaper but partial: require
      `confirmRemoval` for one removal too.
