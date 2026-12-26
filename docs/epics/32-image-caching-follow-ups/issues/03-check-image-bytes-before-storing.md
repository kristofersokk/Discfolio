# 03: Check image bytes before storing them

Status: needs-triage

Retry cannot recover an image whose stored bytes cannot be decoded. `getArtistImage` (`src/library/artist-image.ts`) and the artwork lookups (`src/library/artwork.ts`) store whatever arrives with an image content type, so Retry gets the same bytes from storage, and the browser may keep the `?v=` response for a week, as it is marked immutable. Refreshing album metadata repairs only the Release covers of saved Albums.

Idea: check the image's signature (its first bytes) before storing it, and count a mismatch as a failed load.

Found in the review of epic 32.
