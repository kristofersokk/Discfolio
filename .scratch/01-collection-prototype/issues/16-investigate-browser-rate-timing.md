# 16: Investigate intermittent browser rate-limit timing failure

**Status:** resolved

One full `npm test -- --test-reporter=dot` run failed the browser harness
assertion that successive controlled MusicBrainz requests arrive at least
950 ms apart. A subsequent browser-only run and full suite passed. The
original failure did not report the observed interval.

Investigate whether this reflects request-queue behavior or timing variation
in the loaded test harness. The assertion now reports both request timestamps
to help diagnose a recurrence.

## Answer

- The MusicBrainz queue serializes requests and schedules the next request at
  least one second after the preceding response completes; no queue defect was
  found.
- The browser harness measured elapsed intervals with wall-clock
  `Date.now()`. It now uses monotonic `performance.now()` for both request
  timestamp assertions.
- The browser and artist-browser suites pass with the monotonic measurements.
