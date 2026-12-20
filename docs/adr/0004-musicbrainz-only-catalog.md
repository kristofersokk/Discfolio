# MusicBrainz is the only catalog

Discfolio reads Albums, Releases and their metadata from MusicBrainz alone.
Discogs was added as a second source and then removed. Its API terms do not
allow its details to be stored and require them to be refetched within six
hours. It needed a separate client, an attribution component and policy code.
Linking it to MusicBrainz Releases needed cross-source matching that had to be
conservative enough never to move a Copy to the wrong Release. All of that cost
more than the extra Releases were worth. Other self-hosted collection tools,
such as Aurral, also manage with MusicBrainz alone.

## Consequences

Releases that exist only in Discogs cannot be saved as a specific Release. A
Copy or wish for one is recorded as an Edition and Format with no Release.
There is no cross-source matching, so Release identity is the MusicBrainz ID.
Adding another catalog later would mean redesigning Release identity and
matching from scratch.
