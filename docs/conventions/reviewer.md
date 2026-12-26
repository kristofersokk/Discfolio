# Conventions: reviewer

Read before reviewing an epic. The hard rules for every session are in
[Always](always.md); when a review happens and what follows from it is in
[Coordinator](coordinator.md#review).

One reviewer covers the whole epic on both axes:

- **Spec**: the epic's spec and every ticket's acceptance criteria.
- **Standards**: [Code](code.md) for changed code, [UI](ui.md) for changed UI,
  and the checks below, which nothing else enforces.

## Checks only a review makes

- Every hook script is tested against recorded hook input
  (`tests/fixtures/hook-input/`) for every tool and event its settings entry
  matches, so a wrong field name fails a test.
- A hook that starts a process is tried once in a real session, because Claude
  Code [kills a hook's processes](../development.md#agent-shells) when it
  exits, and the ticket's answer records the trial.
- The built CSS has no overrides of shared components' look, which only a
  design round the user approved may change.
