# 09: Choose the Release card disc summary design

**Type:** follow-up

Found while building [03](./03-store-and-show-discs-tracks-and-tracklist-fingerprint.md).
Release cards gained one line, such as `2 discs: 2× 12" Vinyl · 17 tracks`,
below the format summary, and the metadata table gained Discs and Track count
rows. The conventions ask for visual design changes to be chosen with the
user in rounds of two or three candidates shown in demo mode. 03 ran in a
subagent without that review, so the line uses the card's existing text
style; spec 12 redesigns the Releases list.

**Blocked by:** None.

**Status:** resolved

- [x] Show the current line and one or two alternatives in demo mode (the
      RAYE Album has disc and track data) at desktop and mobile widths, and
      keep the design the user chooses, or fold this into spec 12.

## Answer

Settled in [04](./04-store-and-show-release-identification-details.md#answer),
which showed the disc and track line together with Packaging and the
disambiguation in two rounds of candidates. The user chose C2: the
disambiguation as a tinted badge under the title, and outlined chips with
icons for the disc count, formats, tracks, Packaging and classifications,
with unknown details as muted dashed chips. The chips replace the disc
summary line and the format line.
