# Output of failing builds

Real output of `next build` (`build-*.txt`) and of an `npm test` whose test
build failed (`test-*.txt`), for `tests/check-runner.test.ts`. Captured with
Next.js 16.5.2 on Windows from a temporary page, `src/app/tmp-broken/page.tsx`,
that imported a missing module, had a type error, or threw while it was
prerendered. Only the folder of the checkout is shortened to `C:\Discfolio`.
