# 01: Show metadata provenance and conflicts

**Type:** implementation

**What to build:** Let collectors inspect source-specific metadata for Artists, Albums, Editions, and Releases from item menus. Conflicting values, corrections, unknown legacy provenance, and locally inferred values remain distinguishable instead of appearing as one unqualified fact.

**Blocked by:** None (can start immediately).

**Status:** resolved

- [x] Add item-specific metadata menus for Artists, Albums, Editions, and Releases.
- [x] Show available fields, their origins, conflicting source values, corrections, and unknown or inferred provenance honestly.
- [x] Keep ordinary source labels out of discography and detail views; retain required provider attribution and image credits.
- [x] Do not imply that a locally grouped Edition has a MusicBrainz or Discogs identity.
- [x] Add browser and integration coverage for provenance, conflicts, missing values, and menu accessibility.

## Answer

Implemented on `ticket/06-01` and integrated at merge commit `646880c`
(including `e9cbe362`). Metadata inspection exposes source origins and
conflicts while preserving provider attribution and local Edition identity.

