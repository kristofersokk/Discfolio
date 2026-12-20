# Edition-first collection model

Collectors think in Editions (standard, deluxe), not pressings. The earlier
model recorded which Formats a Release came in, and that was easily mistaken
for ownership. It also made people scan long Release lists and only described
the standard Edition. The Library and Wishlist now start from Editions: a
specific Release is an optional extra detail, and ownership is recorded as
explicit Copies. A Copy is its own record, one per Format when no Release is
chosen, rather than an owned-formats list on the Edition. That lets you hold
several copies and tie a Copy to a specific Release later without another
migration, even though the UI currently assumes one Copy per selection.
Migration 009 is the upgrade path and keeps existing entries. The
[one-time reset](../edition-first-collection-reset.md) was an optional clean
slate, acceptable only because the prototype had no collection data worth
keeping.
