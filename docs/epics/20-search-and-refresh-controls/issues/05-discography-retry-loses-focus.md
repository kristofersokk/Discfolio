# 05: Retry on the Artist page loses the keyboard focus

Status: needs-triage

Pressing Retry after a failed discography load removes the button, so the focus falls to the body (the `role='alert'` blocks in `src/app/artists/[id]/discography.tsx`, also "Retry eligibility" and "Retry saved albums"). The Search page had the same problem and now moves the focus to its status line.

Found by reading the code while fixing the review findings of epic 20; the behavior was there before.
