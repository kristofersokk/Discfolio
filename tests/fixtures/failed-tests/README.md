# Output of a failing test run

Real output of `node --test --test-reporter=spec` for
`tests/check-annotations.test.ts`. Captured with Node.js 26.15.1 on Windows from
three temporary files: one with failing tests of several kinds (a deep
comparison, a test in a suite, a subtest, a `todo` test, an error with a cause
and a timeout), one that throws while it loads, and one that throws after its
test has ended. Only the folder is shortened to `C:/Discfolio`.
