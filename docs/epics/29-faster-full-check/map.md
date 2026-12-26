# 29: Faster full check — issue map

## Decisions-so-far

- The [spec](./spec.md) defines the scope.
- 02 waits for 01 because both change the browser test server and the test setup's build folder.
- 03 waits for 02 because app tests can run in parallel only once they no longer share a dev build folder.
- 01 is resolved: every Next build other than `.next` is `.builds/<name>`, and a test that copies the app into a temporary project must copy `.gitignore`, or Tailwind scans `.builds/` there. See the [01 Answer](./issues/01-keep-extra-builds-under-builds.md#answer).
- 02 is resolved: `npm test` builds `.builds/test` once and app tests run production servers on it, which took `npm test` from 726 s to 445 s. `npm run test:files` runs test files without the build. See the [02 Answer](./issues/02-run-app-tests-against-one-test-build.md#answer).
- 03 is resolved: test files run half the cores at a time, at most six, because `browser.app.test.ts` alone sets the floor of about 91 s. The full check takes about 2 minutes. See the [03 Answer](./issues/03-run-test-files-in-parallel.md#answer).

## Issue order

| Ticket                                                                                          | Blocked by | Status   |
| ----------------------------------------------------------------------------------------------- | ---------- | -------- |
| [01: Keep extra builds under .builds](./issues/01-keep-extra-builds-under-builds.md)            | None       | resolved |
| [02: Run app tests against one test build](./issues/02-run-app-tests-against-one-test-build.md) | 01         | resolved |
| [03: Run test files in parallel](./issues/03-run-test-files-in-parallel.md)                     | 02         | resolved |
