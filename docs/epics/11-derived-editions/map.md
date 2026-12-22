# 11: Derived Editions — issue map

## Decisions-so-far

- The [spec](./spec.md) defines the scope; [ADR 0005](../../adr/0005-editions-derived-from-tracklists.md) records the
  reasons for deriving Editions.
- Derivation with Standard and Unknown replaces manual Editions in one slice,
  so there is never a period with two ways Editions come about.
- Corrections (03) and demo data (04) both need naming (02) and can run in
  parallel.
- [01's Answer](./issues/01-derive-editions-from-tracklists.md#answer): the
  Edition model, when derivation runs, and how a group without shared
  Releases keeps one Edition per kind.
- [02's Answer](./issues/02-name-and-order-derived-editions.md#answer):
  keyword and Expanded naming, the Standard tie-break, the identity rule
  for named Editions, Edition order, and the chosen design: a Formats line
  on Edition cards and the Edition as the first chip on Release cards
  (which also settles [06](./issues/06-choose-how-a-release-card-names-its-edition.md#answer)).
- [07's Answer](./issues/07-tell-apart-editions-with-the-same-name-and-track-count.md#answer):
  Editions that still share a name after the track count are told apart by
  the earliest Release's country, else its date, else a number; "+1 track"
  is singular.
- [04's Answer](./issues/04-show-derived-editions-in-demo-mode.md#answer):
  which demo Albums show which derived Editions, which MusicBrainz Releases
  they use, and where the demo Copies and wishes are.
- [03's Answer](./issues/03-correct-derived-editions.md#answer): Release
  moves and Edition renames stored apart from derived values and applied
  after every derivation, how they keep out of identity matching and
  naming, collector-made Editions, and the chosen designs: menu items with
  dialogs, and "New Edition…" as the Move dialog's last option.

## Issue order

| Ticket                                                                                                                              | Blocked by | Status       |
| ----------------------------------------------------------------------------------------------------------------------------------- | ---------- | ------------ |
| [01: Derive Editions from tracklists, replacing manual Editions](./issues/01-derive-editions-from-tracklists.md)                    | None       | resolved     |
| [02: Name and order derived Editions](./issues/02-name-and-order-derived-editions.md)                                               | 01         | resolved     |
| [03: Correct derived Editions: move a Release, rename an Edition, undo](./issues/03-correct-derived-editions.md)                    | 02         | resolved     |
| [04: Show derived Editions in demo mode](./issues/04-show-derived-editions-in-demo-mode.md)                                         | 02         | resolved     |
| [05: Tell apart an emptied Edition that a Copy or wish keeps](./issues/05-tell-apart-a-kept-emptied-edition.md)                     | None       | needs-triage |
| [06: Choose how a Release card names its Edition](./issues/06-choose-how-a-release-card-names-its-edition.md)                       | None       | resolved     |
| [07: Tell apart Editions with the same name and track count](./issues/07-tell-apart-editions-with-the-same-name-and-track-count.md) | None       | resolved     |
| [08: Show the Packaging "None" as no packaging](./issues/08-show-packaging-none-as-no-packaging.md)                                 | None       | wontfix      |
| [09: Keep a rename when its Edition is removed](./issues/09-keep-a-rename-when-its-edition-is-removed.md)                           | None       | needs-triage |
| [10: Tell apart a derived name that matches a rename](./issues/10-tell-apart-a-derived-name-that-matches-a-rename.md)               | None       | needs-triage |
| [11: Count tracks, not recordings, in Edition names](./issues/11-count-tracks-not-recordings-in-edition-names.md)                   | None       | needs-triage |
| [12: Keep derivation from removing an Edition being saved to](./issues/12-keep-derivation-from-removing-an-edition-being-saved.md)  | None       | needs-triage |
