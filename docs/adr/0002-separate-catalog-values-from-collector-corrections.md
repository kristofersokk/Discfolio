# Separate catalog values from collector corrections

Metadata from external catalogs (MusicBrainz, Discogs) is stored apart from the
collector's corrections, with provenance tracked per field. Legacy values whose
provenance is unknown are preserved rather than treated as safe to overwrite.
Missing fields, incomplete pages and unknown catalog status are never taken as
proof that data does not exist or that an Album is ineligible. This lets
metadata refresh run freely without destroying a collector's work, and keeps
partial or unavailable catalog responses from erasing what is already known.
Undoing it would mean losing the provenance needed to tell the two apart.
