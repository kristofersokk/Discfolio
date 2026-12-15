# 16: Investigate intermittent browser rate-limit timing failure

**Status:** needs-triage

One full `npm test -- --test-reporter=dot` run failed the browser harness
assertion that successive controlled MusicBrainz requests arrive at least
950 ms apart. A subsequent browser-only run and full suite passed. The
original failure did not report the observed interval.

Investigate whether this reflects request-queue behavior or timing variation
in the loaded test harness. The assertion now reports both request timestamps
to help diagnose a recurrence.
