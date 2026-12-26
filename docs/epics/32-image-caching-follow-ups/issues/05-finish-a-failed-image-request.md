# 05: Finish a failed image request

Status: needs-triage

`fetchArtistImage` (`src/app/artist-image.tsx`) throws on a failed response without reading its body, so the browser keeps the request open. `npm run shot` waits for the network to go idle, so it times out on the demo's failed Artist image (`/artists/1ee18fb3-18a6-4c7f-8ba0-bc41cdd0462e`). A trial with `await response.body?.cancel()` before the throw fixed that. `src/app/albums/[id]/release-artwork.tsx` has the same pattern, not tried.

Found while building the review fixes of epic 32.
