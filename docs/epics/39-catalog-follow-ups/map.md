# 39: Catalog follow-ups — issue map

## Decisions-so-far

- The [spec](./spec.md) defines the scope.
- 02 comes first because it is the only one that can change saved data wrongly.
- 04 waits for 03 because both decide what counts as incomplete; 08 also waits for 02 because both change the saving of selections.
- [02](./issues/02-refuse-a-save-from-an-outdated-edition-dialog.md): A save names the Editions its draft was made from and is refused with 409 when the shown ones differ; the dialog then starts over from the current ones.
- [01](./issues/01-choose-how-a-moved-release-shows-its-copy.md): A tinted strip with "Move here" in the Release row and the dialog, which moves at once, and a "Release moved" group with a button in the old Edition card.
- [03](./issues/03-treat-an-incomplete-discovery-as-fresh-for-a-day.md): A discovery that lost something MusicBrainz sent is stored and fresh for a day; a format MusicBrainz does not know is no loss, and only a cover that failed to load makes a refresh ask for a retry.
- [08](./issues/08-show-and-move-a-copy-whose-release-moved.md): A Release that a Copy or wish in its old Album names cannot be added in the new Album; "Move here" moves every such entry in one write, and the old Edition card links to the new Album.
- [04](./issues/04-keep-stored-lists-when-part-of-an-item-is-lost.md): A label, release event or Album credit that lost any part, however deep, keeps the whole stored list and makes the refresh or discovery incomplete; a value sent as null is not a loss.
- [11](./issues/11-keep-an-edition-opened-for-move-here-out-of-the-save.md): After "Move here" an Edition switched on only to reach its exact Releases is switched off again, so a save adds nothing for the whole Edition; one with a saved whole-Edition entry, a ticked format or exact Releases that were already open stays on.
- [06](./issues/06-retry-busy-musicbrainz-answers-with-a-slight-backoff.md): A busy MusicBrainz answer is retried up to four times, after 1, 1.5, 2.25 and 3.4 seconds or a longer `Retry-After`, within a budget of 14 seconds; after giving up, the next request waits only its usual second.
- [07](./issues/07-drop-the-release-scope-of-classifications.md): Classifications are names alone, without `appliesTo`; a stored value that still has it is read, and no migration was added.
- [05](./issues/05-say-when-search-or-a-discography-lost-an-item.md): A search page or discography page that lost a whole item is `incomplete`, and the page says once that some results could not be read; a discography that lost one is loaded, not complete.
- [13](./issues/13-find-why-the-unified-search-test-fails-at-times.md): The search page was right: SQLite commits waited for the busy disk of WSL, so `npm run test:linux` now keeps the temporary files of the tests in memory.

## Issue order

| Ticket                                                                                                                          | Blocked by | Status       |
| ------------------------------------------------------------------------------------------------------------------------------- | ---------- | ------------ |
| [01: Choose how a moved Release shows its Copy](./issues/01-choose-how-a-moved-release-shows-its-copy.md)                       | None       | resolved     |
| [02: Refuse a save from an outdated Edition dialog](./issues/02-refuse-a-save-from-an-outdated-edition-dialog.md)               | None       | resolved     |
| [03: Treat an incomplete discovery as fresh for a day](./issues/03-treat-an-incomplete-discovery-as-fresh-for-a-day.md)         | None       | resolved     |
| [04: Keep stored lists when part of an item is lost](./issues/04-keep-stored-lists-when-part-of-an-item-is-lost.md)             | 03         | resolved     |
| [05: Say when search or a discography lost an item](./issues/05-say-when-search-or-a-discography-lost-an-item.md)               | None       | resolved     |
| [06: Retry busy MusicBrainz answers with a slight backoff](./issues/06-retry-busy-musicbrainz-answers-with-a-slight-backoff.md) | None       | resolved     |
| [07: Drop the Release scope of classifications](./issues/07-drop-the-release-scope-of-classifications.md)                       | None       | resolved     |
| [08: Show and move a Copy whose Release moved](./issues/08-show-and-move-a-copy-whose-release-moved.md)                         | 01, 02     | resolved     |
| [09: Keep the focus when a dialog save fails](./issues/09-keep-the-focus-when-a-dialog-save-fails.md)                           | None       | needs-triage |
| [10: Do not ask for a retry when a stored cover is gone](./issues/10-do-not-ask-for-a-retry-when-a-stored-cover-is-gone.md)     | None       | needs-triage |
| [11: Keep an Edition opened for Move here out of the save](./issues/11-keep-an-edition-opened-for-move-here-out-of-the-save.md) | 08         | resolved     |
| [12: Do not let a stale dialog undo what another tab changed](./issues/12-do-not-let-a-stale-dialog-undo-another-tab.md)        | None       | needs-triage |
| [13: Find why the unified search test fails at times](./issues/13-find-why-the-unified-search-test-fails-at-times.md)           | None       | resolved     |
| [14: Do not let abandoned searches hold up a new one](./issues/14-do-not-let-abandoned-searches-hold-up-a-new-one.md)           | None       | needs-triage |
