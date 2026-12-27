# 03: A failed discography still says it is loading

Status: resolved

When the first catalog page of an Artist fails, the status line reads "Discography incomplete. The last request failed. Loading catalog..." although nothing is loading (`statusText` in `src/app/artists/[id]/discography.tsx`). A discography refresh starts from the first page, so a failed refresh often shows it.

Found while building 20/02; the text was there before.

## Answer

When no total is known, the line of a failed load ends after "The last request failed.". With a total it still says how many entries were loaded.

Test seen failing first: the failed-refresh part of `tests/artist-browser.app.test.ts`, with "Discography incomplete. The last request failed. Loading catalog..." instead of "Discography incomplete. The last request failed.".

The failed screenshots of 20/02 are retaken from the demo: [1280](../screenshots/20-02/20-02-failed-1280.png), [390](../screenshots/20-02/20-02-failed-390.png).
