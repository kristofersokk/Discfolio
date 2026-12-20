# Conservative cross-source Release matching

Releases from different catalogs are merged only on a unique explicit catalog
link, re-verified against MusicBrainz, or on strict heuristic evidence: the same
Album, matching label and catalog number, at least one corroborating field, and
a unique candidate on both sides. Anything ambiguous or conflicting stays
separate and is flagged. We prefer missing a match to making a wrong one: an
accepted match moves Copy and Wishlist references and combines provenance, which
is hard to unpick, while an unmatched pair only shows up as two Releases.
