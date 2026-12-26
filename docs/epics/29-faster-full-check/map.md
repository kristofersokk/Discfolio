# 29: Faster full check — issue map

## Decisions-so-far

- The [spec](./spec.md) defines the scope.
- 02 waits for 01 because both change the browser test server and the test setup's build folder.
- 03 waits for 02 because app tests can run in parallel only once they no longer share a dev build folder.

## Issue order

| Ticket                                                                                          | Blocked by | Status          |
| ----------------------------------------------------------------------------------------------- | ---------- | --------------- |
| [01: Keep extra builds under .builds](./issues/01-keep-extra-builds-under-builds.md)            | None       | ready-for-agent |
| [02: Run app tests against one test build](./issues/02-run-app-tests-against-one-test-build.md) | 01         | ready-for-agent |
| [03: Run test files in parallel](./issues/03-run-test-files-in-parallel.md)                     | 02         | ready-for-agent |
