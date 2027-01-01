# 12: The build fails when Google Fonts cannot be reached

**Type:** implementation

**What to build:** a build that does not fail when `fonts.gstatic.com` cannot be reached, for example with the font files in the repository (`next/font/local`). Found while building [11](./11-change-requests-only-after-the-page-has-loaded.md).

`src/app/layout.tsx` loads Inter with `next/font/google`, so `next build` downloads it. One full check failed with "Error while requesting resource" for the Inter files, and `test:standalone` failed after it. The same commit passed on the next run.

**Blocked by:** None

**Status:** needs-triage
