# 04: Keep stored lists when part of an item is lost

**Type:** implementation

**What to build:** The fix for [24/14](../../24-catalog-and-edition-correctness/issues/14-treat-dropped-credits-and-label-fields-as-incomplete.md). Artist credits, labels and release events that parsing had to shorten or strip of a value never replace the stored list, and the refresh or discovery counts as incomplete. See the [spec](../spec.md).

**Blocked by:** 03

**Status:** resolved

- [x] Album credits that lost a credit, or a value inside one such as the Artist's ID, keep the stored credits and artist name.
- [x] A label list whose item lost its ID or another value, and a release event list whose item lost its area or date, keep the stored list. So does a loss deeper inside an item.
- [x] A value that MusicBrainz leaves out or sends as null is not a loss.
- [x] Each case has a test that fails first.

## Answer

**What counts as a loss.** `lostParts` in `src/catalog/musicbrainz-response.ts` tells whether parsing dropped anything from a value, however deep: an item of a list or a property of an object. Labels, release events and Album credits use it, through `releaseIdentification`, the `incomplete` of `browseReleases` and `creditsComplete` in `getAlbumForRefresh`. A list with a loss is unknown, so the stored one stays, and the refresh or discovery is incomplete without asking for a retry.

A loss in a value that Discfolio does not store, such as an alias of the credited Artist or the area of a label, counts too, as the ticket asks for any loss deeper inside an item.

**Null is not a loss.** `droppedFields` no longer lists a property that MusicBrainz sent as null where the schema wants a value, such as the date of a release event. This holds for its other uses as well: a null list of release events no longer makes a discovery incomplete, and a null pregap or null data tracks no longer make a track count unknown. A null item of a list is still a lost item.

**An Album credit without an Artist ID** still keeps the stored credits and makes the refresh incomplete, also when MusicBrainz left the ID out. That rule is older than this ticket and has its own browser test. It is not a loss, but new credits without the ID would replace a known one.

**Tests seen failing first,** in `tests/release-metadata.test.ts`: for labels and release events, each case stored the damaged list with `incomplete` false, and a null list of release events gave `incomplete` true; for Album credits, a dropped credit, credited name or join phrase, or a loss inside the Artist, gave `incomplete` false and replaced the stored credits. The lost Artist and Artist ID already kept them.
