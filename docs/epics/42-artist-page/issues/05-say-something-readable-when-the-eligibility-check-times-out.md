# 05: Say something readable when the eligibility check times out

**Type:** bug

**Status:** needs-triage

**Found in:** [01](./01-choose-the-artist-page-layout.md), while drawing the loading page.

The Artist page asks for the saved Albums' eligibility with a time limit of 3 seconds (`AbortSignal.timeout(3000)` in `src/app/artists/[id]/discography.tsx`). When the request takes longer, the page shows the error's own message, "signal timed out", above "Retry eligibility". It does not say what failed or what to do, unlike the page's other errors, such as "Saved album eligibility could not be loaded. Please retry.", which is only used when the thrown value is not an `Error`.

To see it, leave `/api/artists/<id>/eligibility` unanswered for more than 3 seconds.
