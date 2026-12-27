# 38: Retro findings: Linux tests, the test queue and design rounds — issue map

## Decisions-so-far

- The [spec](./spec.md) defines the scope.
- 06 waits for 03 because both change `scripts/shot.mjs`. The rest can run in any order.
- [02](./issues/02-let-every-test-run-take-its-turn.md): Every test run takes the shared turn in `scripts/run-tests.mjs`; `DISCFOLIO_TEST_TURN` tells the tests of a full check that the turn is already theirs.
- [03](./issues/03-take-screenshots-without-outlines.md): Screenshots outline nothing unless --outline is given, and the conventions ask for plain pictures with a label.
- [06](./issues/06-make-comparison-sheets-with-one-command.md): npm run sheet makes a labelled comparison sheet from a JSON file, and npm run shot --hold keeps requests open for a loading state.
- [07](./issues/07-keep-a-worktree-that-has-no-commits-yet.md): A branch counts as having commits when its Git log shows one made on it since its creation; a fast-forward, rebase or reset does not count, except a fast-forward of an `integration/*` branch to a ticket
- [04](./issues/04-keep-the-coordinator-in-the-main-folder.md): The branch guard refuses a main-session command that moves its shell into a worktree; a subagent is known by the `agent_id` in its hook input, and what the guard cannot tell is allowed
- [01](./issues/01-run-changed-browser-tests-on-linux-before-landing.md): `npm run test:linux -- --changed` runs the browser tests that differ from the merge base with `main`, before an epic that changes the look lands; WSL already catches the flaw of epic 22, so it gets no extra fonts
- [05](./issues/05-plan-design-tickets-first.md): A spec that changes how something looks plans one shared `Type: design` ticket that blocks the building, unless there is one sensible answer.

## Issue order

| Ticket                                                                                                                    | Blocked by | Status       |
| ------------------------------------------------------------------------------------------------------------------------- | ---------- | ------------ |
| [01: Run changed browser tests on Linux before landing](./issues/01-run-changed-browser-tests-on-linux-before-landing.md) | None       | resolved     |
| [02: Let every test run take its turn](./issues/02-let-every-test-run-take-its-turn.md)                                   | None       | resolved     |
| [03: Take screenshots without outlines](./issues/03-take-screenshots-without-outlines.md)                                 | None       | resolved     |
| [04: Keep the coordinator in the main folder](./issues/04-keep-the-coordinator-in-the-main-folder.md)                     | None       | resolved     |
| [05: Plan design tickets first](./issues/05-plan-design-tickets-first.md)                                                 | None       | resolved     |
| [06: Make comparison sheets with one command](./issues/06-make-comparison-sheets-with-one-command.md)                     | 03         | resolved     |
| [07: Keep a worktree that has no commits yet](./issues/07-keep-a-worktree-that-has-no-commits-yet.md)                     | None       | resolved     |
| [08: Clean up Linux tests that were stopped by force](./issues/08-clean-up-linux-tests-that-were-stopped-by-force.md)     | None       | needs-triage |
