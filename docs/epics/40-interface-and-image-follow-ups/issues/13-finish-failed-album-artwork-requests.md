# 13: Finish failed Album artwork requests

**Status:** needs-triage

`src/app/album-artwork.tsx` returns on an answer that is not OK without cancelling its body, so the browser keeps the request open, as the Artist image and Release cover did before [40/05](./05-finish-failed-image-requests.md). `npm run shot` may then time out on a page with such an Album cover. It also reads an OK answer that is not an image into an object URL.

Found by reading the code in 40/05, not tried.
