# 04: Keep stored lists when part of an item is lost

**Type:** implementation

**What to build:** The fix for [24/14](../../24-catalog-and-edition-correctness/issues/14-treat-dropped-credits-and-label-fields-as-incomplete.md). Artist credits, labels and release events that parsing had to shorten or strip of a value never replace the stored list, and the refresh or discovery counts as incomplete. See the [spec](../spec.md).

**Blocked by:** 03

**Status:** ready-for-agent

- [ ] Album credits that lost a credit, or a value inside one such as the Artist's ID, keep the stored credits and artist name.
- [ ] A label list whose item lost its ID or another value, and a release event list whose item lost its area or date, keep the stored list. So does a loss deeper inside an item.
- [ ] A value that MusicBrainz leaves out or sends as null is not a loss.
- [ ] Each case has a test that fails first.
