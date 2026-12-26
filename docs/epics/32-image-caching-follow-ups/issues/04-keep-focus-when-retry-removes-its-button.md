# 04: Keep focus when Retry removes its own button

Status: needs-triage

Pressing Retry on a failed Artist image (`src/app/artist-image.tsx`) or a failed Release cover (`src/app/albums/[id]/release-artwork.tsx`) replaces the error, its button included, with the loading Skeleton. Keyboard focus is then lost to the page, so a keyboard or screen reader user has to find their place again.

Idea: one ticket for every Retry that removes its own button, moving focus to the region that replaces it.

Found in the review of epic 32.
