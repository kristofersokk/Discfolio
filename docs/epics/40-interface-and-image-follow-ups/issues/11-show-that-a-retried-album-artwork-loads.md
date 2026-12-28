# 11: Show that a retried Album artwork loads

**Status:** needs-triage

After Retry on a failed Album artwork (`src/app/album-artwork.tsx`), the error and its button stay until the answer comes, so nothing shows that the image is loading, and a second failure looks as if the press did nothing. Failed Artist images and Release covers show their Skeleton again.

Found by reading the code in [40/03](./03-keep-the-focus-when-retry-removes-its-button.md).
