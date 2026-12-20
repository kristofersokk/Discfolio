# 02: Triage the failing artwork transition browser test

**Type:** follow-up

**What to investigate:** During ticket 01 validation, `npm test` failed one
browser test, both with the ticket's changes and on the unchanged
`integration/07-path-alias-imports` base. Find out whether the test or the
application is wrong, and make `npm test` pass from a clean checkout.

**Blocked by:** None.

**Status:** needs-triage

## Findings to triage

- `tests/artwork-transition-browser.test.ts`, test "the clicked Album artwork
  participates in navigation to its detail", fails every time (three runs with
  the change, one run on the base without it) on Windows 11 with Node.js
  26.15.1.
- The failing assertion expects `data-transition-animations` on `<html>` to
  contain `view-transition-new(album-00000000-0000-0000-0000-000000000002)`.
  The recorded animations contain `view-transition-old(album-…-0002)` but no
  matching `view-transition-new(album-…-0002)`:

    ```
    ["::view-transition-group(page-content)","::view-transition-old(root)",
     "::view-transition-new(page-content)","::view-transition-new(page-content)",
     "::view-transition-old(page-content)","::view-transition-old(page-content)",
     "::view-transition-old(album-00000000-0000-0000-0000-000000000002)",
     "::view-transition-group(root)","::view-transition"]
    ```

- All other 138 tests pass.
