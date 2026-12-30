# Conventions: reviewer

Read before reviewing an epic. The hard rules for every session are in
[Always](always.md); when a review happens and what follows from it is in
[Coordinator](coordinator.md#review).

One reviewer covers the whole epic on both axes:

- **Spec**: the epic's spec and every ticket's acceptance criteria.
- **Standards**: [Code](code.md) for changed code, [UI](ui.md) for changed UI,
  and the checks below, which nothing else enforces.

## Checks only a review makes

- A code ticket's Answer names the tests that were seen failing and their
  failure, as [step 7 of Building a ticket](implementer.md#building-a-ticket)
  asks; report a ticket whose Answer lacks this.
- The same step asks the Answer to name each test or assertion that was removed
  or weakened. Look in the diff for ones that no Answer names, and check that
  what they guarded still works.
- Every hook script is tested against recorded hook input
  (`tests/fixtures/hook-input/`) for every tool and event its settings entry
  matches, so a wrong field name fails a test.
- A hook that starts a process is tried once in a real session, because Claude
  Code [kills a hook's processes](../development.md#agent-shells) when it
  exits, and the ticket's answer records the trial.
- A new or changed script that stops processes or deletes files is tried on
  scratch fixtures against a reused process id, a file or folder that is not
  its own, and a rerun after it stopped halfway.
- The built CSS has no overrides of shared components' look, which only a
  design round the user approved may change.
