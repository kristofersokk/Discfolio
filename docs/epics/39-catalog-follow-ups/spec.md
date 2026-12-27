# 39: Catalog follow-ups

Status: ready-for-agent

## Problem Statement

Epic 24 left gaps in how Discfolio handles MusicBrainz answers and moved Releases:

- A collection dialog that was open while the Editions were derived again can save a Copy to the wrong Edition, which also loses the date it was added.
- A Release that MusicBrainz moved to another Album looks unowned there, although a Copy in the old Album names it, so the collector can own it twice.
- An Album whose discovery stays incomplete repeats it on every visit, and Refresh always asks for a retry that cannot help.
- Album credits, labels and release events that were only partly readable can replace complete stored ones.
- Search and discographies drop unreadable items without saying so.
- Requests give up after three busy answers from MusicBrainz, about one in eight when half the answers are busy.
- Classifications still carry a scope that nothing uses.

The claims were checked by reading the code at triage, not by running it.

## Solution

- The server refuses a save made from outdated Editions, and the dialog shows the current ones.
- The new Album shows that a Release is owned or wanted under the old one and offers to move the entry. The old Album says where the Release went.
- A discovery that finished but lost items counts as fresh for a day.
- Partly readable lists never replace stored ones.
- Search and discographies say when results could not be read.
- Busy answers are retried more often, with a slight exponential backoff.

## User Stories

1. As a collector, I want an outdated dialog refused, so that my Copies stay on the right Edition with their dates.
2. As a collector, I want to see that I own or want a Release that moved to another Album, so that I do not add it twice.
3. As a collector, I want to move such a Copy or wish to the new Album, so that it is where the Release is.
4. As a collector, I want the old Album to say where the Release went, so that I understand what my Copy names.
5. As a collector, I want an Album to open without repeating a discovery that cannot get better, so that it opens quickly.
6. As a collector, I want Refresh to ask for a retry only when one can help.
7. As a collector, I want known credits, labels and release events kept when MusicBrainz sends a damaged answer.
8. As a collector, I want to know when search results or a discography lack items.
9. As a collector, I want discovery to get through a busy spell of MusicBrainz.

## Implementation Decisions

- 01, 08: A Copy or wish never moves by itself. The new Album's Release row says that the Release is in the Library or on the Wishlist under the old Album, adding or wishing for it there is refused, and "Move here" moves the entry. The old Album's Edition card says that a Copy or wish names a Release now listed under the new Album, with a link, also when the Edition still has other Releases. The [glossary](../../glossary.md) has the rule.
- 02: The client sends the IDs and kinds of the Editions its draft was made from; the server answers 409 when they differ from the Album's current ones. The unsaved choices are dropped, because carrying them over would mean guessing. The alternative, asking for confirmation of a single removal too, was turned down as partial.
- 03: `release_discovery` already has `completedAt` and `incomplete`, so an incomplete discovery that reached the end stores both and counts as fresh for one day; a complete one stays fresh for 30. A Disc without a format no longer makes a discovery incomplete: MusicBrainz does not know the format, and nothing was lost.
- 04: A list that lost part of an item is treated as one that lost an item: the whole stored list stays, and the refresh is incomplete.
- 05: The search cache keeps its 24 hours, also for a page that lost items, because the item is likely to stay unreadable and the user can refresh by hand.
- 06: Up to five tries, with waits of 1, 1.5, 2.25 and 3.4 seconds, or longer when `Retry-After` asks for it. `REFRESH_REQUEST_BUDGET` rises from 8 to about 14 seconds to fit them. Other requests wait longer behind a struggling one, which was accepted.
- 07: `appliesTo` goes from the types and code. It exists only inside the `classifications` JSON column, which the baseline migration creates without naming it, so there is no SQL to change and no migration. A stored value with it is still read.

## Testing Decisions

- Each bug ticket starts with a test that fails on the current code.
- Parsing and request tickets (04 to 07) are tested through the MusicBrainz client's public functions with controlled answers, as `tests/musicbrainz-dropped-items.test.ts` does. 06 uses no real waiting beyond what such tests already do.
- 02, 03 and 08 are tested through the collection and discovery functions with a test database, as `tests/edition-selections.test.ts`, `tests/release-discovery.test.ts` and `tests/release-album-move.test.ts` do, and their UI through browser tests.

## Out of Scope

- Noticing Releases that MusicBrainz deleted ([24/16](../24-catalog-and-edition-correctness/issues/16-notice-releases-that-an-album-no-longer-has.md), won't fix). They stay listed.
- Moving Copies or wishes to another Album automatically.

## Further Notes

Decided with the user in the follow-up triage on 2026-12-27. The tickets replace 24/12, 24/13, 24/14, 24/18, 24/19, 24/20 and 24/21, which were resolved at triage. The user wants one design round for 01 and [40/01](../40-interface-and-image-follow-ups/issues/01-choose-the-retry-of-small-failed-covers.md) together; neither epic waits for the other otherwise.
