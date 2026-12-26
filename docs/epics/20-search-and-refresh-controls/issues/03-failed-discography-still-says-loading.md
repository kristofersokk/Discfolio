# 03: A failed discography still says it is loading

Status: needs-triage

When the first catalog page of an Artist fails, the status line reads "Discography incomplete. The last request failed. Loading catalog..." although nothing is loading (`statusText` in `src/app/artists/[id]/discography.tsx`). A discography refresh starts from the first page, so a failed refresh often shows it.

Found while building 20/02; the text was there before.
