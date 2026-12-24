# 10: Tell apart a derived name that matches a rename

**Type:** follow-up

Found while building [03](./03-correct-derived-editions.md). A rename is
refused when another Edition of the Album already shows that name, but the
check runs only when the rename is saved. A later refresh can derive the
same name for another Edition, for example a new "Deluxe edition" after the
collector renamed an Unknown edition to "Deluxe edition". Derived names are
told apart only from each other, so the Album then shows two Editions with
the same name. The same holds for a collector-made Edition's name, for
example "Deluxe edition" made before MusicBrainz lists a Deluxe Release.

**Blocked by:** None.

**Status:** needs-triage

- [ ] Decide how a derived name that matches a collector's rename is told
      apart, for example by the derived rules (track count, country, date)
      or by marking the renamed one, and where the collector is told. Cover
      collector-made Edition names too.

## Comments

- 2026-12-25: Decided in the follow-up triage; replaced by [24/10](../../24-catalog-and-edition-correctness/issues/10-tell-derived-names-apart-from-collector-names.md), which resolves this issue.
