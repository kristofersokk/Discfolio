# 06: Remember that an Artist has no image

**Type:** enhancement

**Status:** needs-triage

**Found in:** [02](./02-store-the-artist-and-discography.md), while checking which requests a stored Artist page still makes.

An Artist image is stored, but that an Artist has none is not: `getArtistImage` in `src/library/artist-image.ts` returns null without a write. Every reload of such an Artist's page therefore asks MusicBrainz for the Artist's links again (`artist/<id>?inc=url-rels`), and Wikidata and Commons when it has some. The page itself now opens from storage, so this is the one MusicBrainz request left. While MusicBrainz is busy or down, the page shows "Artist image could not be loaded." instead of the placeholder.

[04](./04-show-an-artist-description.md) stores that an Artist has no description, and fetches it again with the discography's update or refresh. The missing image could follow the same rule, and both start from the same Wikidata item.

To see it, open an Artist without an image after the discography has loaded, stop MusicBrainz and reload.
