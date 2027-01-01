# 53: Retro findings: checks, network guard and Docker — issue map

## Decisions-so-far

- The [spec](./spec.md) defines the scope.
- The tickets do not depend on each other. 02 before 03 is useful, because a test that used the internet gets faster too, and so is 03 early, because every later check gains from it.

## Issue order

| Ticket                                                                                                | Blocked by | Status          |
| ----------------------------------------------------------------------------------------------------- | ---------- | --------------- |
| [01: Start the Docker image in CI](./issues/01-start-the-docker-image-in-ci.md)                       | None       | ready-for-agent |
| [02: Keep tests off the internet](./issues/02-keep-tests-off-the-internet.md)                         | None       | ready-for-agent |
| [03: Make the full check shorter](./issues/03-make-the-full-check-shorter.md)                         | None       | ready-for-agent |
| [04: Do not repeat the full check for docs](./issues/04-do-not-repeat-the-full-check-for-docs.md)     | None       | ready-for-agent |
| [05: Review overlapping and outdated changes](./issues/05-review-overlapping-and-outdated-changes.md) | None       | ready-for-agent |
| [06: Follow a variable in the branch guard](./issues/06-follow-a-variable-in-the-branch-guard.md)     | None       | ready-for-agent |
| [07: Split the Artist page's discography](./issues/07-split-the-artist-discography.md)                | None       | ready-for-agent |
