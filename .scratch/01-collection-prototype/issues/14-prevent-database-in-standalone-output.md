# 14: Prevent local database inclusion in standalone output

**Type:** investigation

**Status:** resolved

An isolated production build was observed to copy the repository's local
`.data\discfolio.sqlite` into the Next.js standalone output. This can expose
collection data when build artifacts or images are distributed.

Investigate the output-tracing and packaging behavior, and ensure local
databases and SQLite sidecars are excluded without breaking standalone
deployment. Add a regression check using synthetic data; do not inspect or
include a real database.

## Answer

- Excluded local `.data` files from route and server traces and added a
  standalone regression assertion for the database and SQLite sidecars.
- Production build and standalone persistence checks pass with isolated
  output and synthetic database data.
