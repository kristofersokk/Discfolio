# 02: Say in Edition names what differs

**Type:** implementation

**What to build:** Editions that share a name are told apart by the title of an extra Disc, else by their Format, before the country or date. See the [spec](../spec.md).

**Blocked by:** None

**Status:** ready-for-agent

- [ ] A test with the Releases of "Port of Morrow" fails first and then gives "Expanded edition (+4 tracks, Acoustic EP)" and "Expanded edition (+4 tracks, Digital)".
- [ ] Editions that these details leave alike, or one without such a detail, are told apart by country, date or number as before.
- [ ] A Disc title that repeats the Edition's name or the Album's title is not used, and a title with brackets or a number at its end does not break the matching of stored Editions.
- [ ] Deriving again renames a stored Edition and keeps its identity, Copies, wishes, moved Releases and the collector's rename.
- [ ] A name told apart from a collector's own name follows the same order.
- [ ] The demo has two such Editions.
