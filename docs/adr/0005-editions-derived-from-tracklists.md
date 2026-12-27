# Editions derived from tracklists

Collectors think in Editions (standard, deluxe), not pressings, and an Edition
has to span Formats: the same deluxe album on vinyl and CD is one Edition.
MusicBrainz has no Edition concept, and grouping Releases by hand made
collectors sort long Release lists. Releases of one Album that contain the same
set of MusicBrainz recordings are one Edition, whatever their Format.
Recordings are shared across Formats, so this groups vinyl, CD and digital
Releases of the same tracklist together without anyone sorting them by hand.

We did not drop Editions and save Releases directly, because that loses the
cross-Format grouping. We did not keep hand-made Editions, because they made
collectors do work that the catalog data can do.

Each Edition is named by rules, in this order:

1. The Standard edition has the tracklist of the Album's earliest official
   Release. On a tie, the tracklist shared by the most Releases wins.
2. A keyword in a Release's disambiguation, title or disc titles names the
   Edition, for example Deluxe, Super Deluxe, Expanded, Anniversary or
   Remastered.
3. A tracklist that adds to the Standard one, with no keyword, is an Expanded
   edition with its number of extra tracks.
4. Anything else goes in the Unknown edition. So does every Release with no
   tracklist in MusicBrainz.

Editions are stored and derived again on every catalog refresh. The new groups
are matched to the stored Editions by the Releases they share, so Copies and
wishes keep pointing at the right Edition after MusicBrainz edits. A collector
can move a Release to a different Edition or rename one. Those corrections are
kept per Release and always override the derived result (see
[ADR 0002](0002-separate-catalog-values-from-collector-corrections.md)).
When MusicBrainz moves a Release to another saved Album, the Release moves only
once an answer names that Album as its own; a list that lacks it proves
nothing. Its move by the collector waits in the old Album in case it returns.
A renamed Edition that is left empty is hidden, not removed, so its rename is
there when its Releases come back. So is one that such a waiting move points
to.
When a derived name matches a name the collector gave, the collector's stays
and the derived one is told apart, for example by its track count.
Hand-made Editions are still not how Editions start, but a collector can make
one for a Release the rules place wrongly and move it there. Such an Edition
is a correction too: derivation never matches, renames or removes it.

## Consequences

Deriving Editions needs every Release of an Album with its recordings, which
takes several rate-limited MusicBrainz requests for Albums with many Releases.
Remasters often get new MusicBrainz recordings and so become their own Edition.
A Release with one bonus track becomes an Expanded edition. Ownership is still
recorded as Copies: one per Format when no Release is chosen, optionally tied
to a specific Release.
