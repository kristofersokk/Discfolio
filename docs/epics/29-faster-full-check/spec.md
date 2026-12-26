# 29: Faster full check

Status: needs-info

## Problem Statement

The full `npm run check` takes about 16 minutes, almost all of it the app tests, which run one file at a time. Epic 28 moves the full check to once per epic, but it still delays every epic's end and every check after a merge that combines UI tickets.

## Solution

To be decided. Candidates raised so far:

- Run test files in parallel instead of one at a time, after isolating whatever state they share (databases, ports, local state, demo records).
- Share one app server across the app tests instead of starting one per file.

## Open questions

1. Which state do the tests share today, and what does isolating it cost?
2. Which candidate, or both, and in what order?
3. What full-check time would count as done?

## Further Notes

- Split out of [epic 28](../28-check-levels/spec.md) in a grilling session on 2026-12-26. Its spec and tickets wait for a discussion of the open questions; it blocks no other epic.
