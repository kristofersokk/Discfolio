# 03: Treat an incomplete discovery as fresh for a day

**Type:** implementation

**What to build:** The fix for [24/20](../../24-catalog-and-edition-correctness/issues/20-treat-an-incomplete-discovery-as-fresh-for-a-while.md). A discovery that reached the last page but lost items stores its completion time and counts as fresh for one day. A Disc without a format no longer makes a discovery incomplete. See the [spec](../spec.md).

**Blocked by:** None

**Status:** ready-for-agent

- [ ] Visiting an Album within a day of such a discovery starts no new one; after a day it does. A complete discovery stays fresh for 30 days.
- [ ] The page still says that results may be incomplete while the stored discovery is. The releases route no longer derives this from freshness alone.
- [ ] A Release with a Disc without a format leaves the discovery complete, and its Formats stay unknown as now.
- [ ] A refresh whose only gaps are details that MusicBrainz sent in an unreadable form says that it finished but some details could not be read, and does not ask for a retry. A gap that a retry can fix, such as a cover that failed to load, still asks for one.
