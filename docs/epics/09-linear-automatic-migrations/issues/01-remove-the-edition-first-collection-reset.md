# 01: Remove the Edition-first collection reset

**Type:** implementation

**What to build:** No trace of the one-time Edition-first collection reset remains: its destructive command, npm script, document, test and every mention outside earlier epics are gone.

**Blocked by:** None (can start immediately). Epic 08 must be resolved first.

**Status:** ready-for-agent

- [ ] Delete the reset script, its npm script, the reset document and the test case that runs the script.
- [ ] Remove every reference to the reset from the database docs and other current docs; earlier epics stay as they are.
- [ ] The destroy command and the migration create and up commands keep working.
- [ ] Every CI check passes.
