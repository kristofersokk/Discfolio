# 46: Catalog and artwork follow-ups

Status: resolved

## Problem Statement

Epics 39 and 40 left these flaws:

- A collection dialog that was opened before another tab changed the Album can undo that change. Removing a wish in it can even add a Copy that was deleted.
- "Refresh album metadata" asks for a retry each time when a stored cover is no longer at the Cover Art Archive, although a retry gets the same answer.
- Searches that were replaced still take their turn at MusicBrainz, so the new one waits up to two seconds longer for each.
- Retry on a failed Album artwork shows nothing until the answer comes, and a failed answer keeps its request open.
- When a request fails, the Library, Wishlist, Search and Album pages can show the browser's own message, such as "Failed to fetch", or raw validation errors.

## Solution

- An outdated dialog is refused and starts over from what is saved now.
- A stored cover that is gone at its source is kept, and the refresh says nothing about it.
- A cancelled search leaves the queue unless it was already sent.
- A retried Album artwork shows its Skeleton, and failed requests are finished.
- A failed request says in plain words what failed and what to do.

## User Stories

1. As a collector, I want a save to never undo what I changed in another tab, so that my Library stays right.
2. As a collector, I want to be asked for a retry only when it can help, so that I can trust the message.
3. As a collector, I want a new search to start at once, so that searches I gave up do not slow it down.
4. As a collector, I want to see that a retried cover is loading, so that I know my press did something.
5. As a collector, I want to read what failed and what I can do, so that an error does not leave me guessing.

## Implementation Decisions

- 01: Refusing the save was chosen over saving only what the collector changed. It works as the check of the Editions already does and is simpler; unsaved choices are lost, which is accepted because it is rare.
- 01 is written for the dialog as [epic 41](../41-album-wishes-and-direct-wishlist/spec.md) leaves it, which removes its Wishlist half.
- 02: The refresh does not mention the kept cover, because the collector can do nothing about it.
- 03: The results of a search that was already sent are saved, because MusicBrainz has done the work by then.
- 04 has one sensible look, that of the other images, so it needs no design round.
- 05 changes only the words of errors, not where or how they show.

## Testing Decisions

- 01 and 02 are tested through the collection and refresh functions with a test database, and the dialog of 01 in a browser, as in `tests/outdated-edition-dialog-browser.app.test.ts`.
- 03 is tested against a local stand-in for MusicBrainz that records the order of its requests.
- 04 is tested in a browser with failed answers, and 05 with an app that cannot be reached and with answers in an unexpected form.

## Out of Scope

- Merging the changes of two tabs.
- Cancelling requests to MusicBrainz other than searches.

## Further Notes

- Written from the follow-up triage on 2026-12-28, with the user's approval. Replaces [39/10](../39-catalog-follow-ups/issues/10-do-not-ask-for-a-retry-when-a-stored-cover-is-gone.md), [39/12](../39-catalog-follow-ups/issues/12-do-not-let-a-stale-dialog-undo-another-tab.md), [39/14](../39-catalog-follow-ups/issues/14-do-not-let-abandoned-searches-hold-up-a-new-one.md), [40/11](../40-interface-and-image-follow-ups/issues/11-show-that-a-retried-album-artwork-loads.md) and [40/13](../40-interface-and-image-follow-ups/issues/13-finish-failed-album-artwork-requests.md).
- Waits for epic 41, which changes the same dialog. [Epic 45](../45-split-the-largest-source-files/spec.md) waits for this one, because it splits files that 01 and 03 change.
- 05 was added on 2027-01-01 with the user's approval. It replaces [42/07](../42-artist-page/issues/07-say-something-readable-when-a-request-fails-on-the-other-pages.md).
- 06 and 07 were added on 2027-01-01 with the user's approval. 06 replaces [44/14](../44-retro-findings-focus-design-coverage-and-waiting/issues/14-the-standalone-output-has-the-whole-project.md). Neither changes what the collector sees.
- 01 was built and landed with [epic 41](../41-album-wishes-and-direct-wishlist/spec.md), whose review needed the same check.
