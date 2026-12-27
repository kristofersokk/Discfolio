# 03: Treat an incomplete discovery as fresh for a day

**Type:** implementation

**What to build:** The fix for [24/20](../../24-catalog-and-edition-correctness/issues/20-treat-an-incomplete-discovery-as-fresh-for-a-while.md). A discovery that reached the last page but lost items stores its completion time and counts as fresh for one day. A Disc without a format no longer makes a discovery incomplete. See the [spec](../spec.md).

**Blocked by:** None

**Status:** resolved

- [x] Visiting an Album within a day of such a discovery starts no new one; after a day it does. A complete discovery stays fresh for 30 days.
- [x] The page still says that results may be incomplete while the stored discovery is. The releases route no longer derives this from freshness alone.
- [x] A Release with a Disc without a format leaves the discovery complete, and its Formats stay unknown as now.
- [x] A refresh whose only gaps are details that MusicBrainz sent in an unreadable form says that it finished but some details could not be read, and does not ask for a retry. A gap that a retry can fix, such as a cover that failed to load, still asks for one.

## Answer

**What counts as incomplete.** A Release discovery or refresh is incomplete when something MusicBrainz sent was lost, not when MusicBrainz does not know a detail:

- `browseReleases` (`src/catalog/musicbrainz.ts`) sets `incomplete` when parsing dropped a Release, a Disc, a Disc's format, a label, a release event or the whole list of release events;
- `listCatalogReleases` (`src/library/editions.ts`) adds a Release with a blank title, and one stored in another Album whose Release Group ID is missing, as before.

A Disc whose format is null, left out or blank no longer counts, and neither does a Release with no Discs listed, for the same reason. Their Formats stay unknown. A track that was lost did not count before and still does not: it only makes the track count unknown. 04 can add its cases to the `incomplete` of `browseReleases` and to `creditsComplete`; the rest follows.

**Fresh for a day.** `discoverReleasePage` stores `completedAt` whenever it reaches the last page. `storedDiscovery`, which replaces `releasesAreFresh`, answers `fresh` (one day when incomplete, else 30) and `incomplete` (not fresh, or lost something), and the releases route passes both on. The page keeps its message and its Retry button, which starts a new discovery, while the stored one is incomplete.

**Refresh.** Each step and cursor of a refresh carries `retryable` beside `incomplete`. Only a cover that failed to load sets it, as MusicBrainz sends the same answer again and a request that failed throws an error with its own message. When nothing is retryable, the page says "Catalog refresh finished, but some details from MusicBrainz could not be read." as a status instead of an alert, with the toast "Catalog refreshed. Some details could not be read." An Album whose eligibility stays unknown because no Release has a status gets this message too. A refresh interrupted before this change starts over, because its saved cursor lacks the new field.

A stored cover that is gone from its source still asks for a retry; that is recorded as [10](./10-do-not-ask-for-a-retry-when-a-stored-cover-is-gone.md).

**Tests seen failing first:** in `tests/release-metadata.test.ts`, the day and 30-day test and the dropped Release test (`fresh` was false) and the Disc format test (`incomplete` was true without a format); in `tests/release-discovery.test.ts`, the stored incomplete discovery (`fresh` was false); in `tests/artwork.test.ts` and the label list test, `retryable` was undefined. With the two old page components, `tests/browser.app.test.ts` got "Catalog refresh is incomplete … please retry" instead of the new message, and `tests/release-discovery-browser.app.test.ts` timed out waiting for Retry beside a fresh incomplete discovery.

**Review in the demo,** with the answers of the refresh and of the stored discovery changed in the browser. New is the line above Releases and the toast; the line under the Releases heading is today's, now also shown for a fresh discovery that lost something:

![Refresh with unreadable details, desktop](../screenshots/39-03/unreadable-details-1280.png)

![Refresh with unreadable details, mobile](../screenshots/39-03/unreadable-details-390.png)
