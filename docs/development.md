# Local development

## Requirements

- Node.js 26 and npm

Install dependencies and prepare Playwright:

```sh
npm ci
npx playwright install chromium
```

Apply database migrations and start the development server:

```sh
npm run db:migration:up
npm run dev
```

Open http://localhost:47183. The backend health endpoint is available at
http://localhost:47183/api/health. Set `PORT` to override the local default.
The local database defaults to `.data/discfolio.sqlite`; set
`DISCFOLIO_CONFIG_DIR` to use another directory.

## Demo mode

Run `npm run demo` to start the application with deterministic real-catalog
fixture data and local mock catalog and artwork services. Open the printed
`/demo` URL to navigate the Library, Wishlist, album details, search modes,
and artist discography. The preview uses a fresh temporary database and removes
it when the server exits; it does not use or alter the local collection
database. Collection browsing stays usable offline from seeded text while
Release and artwork details are loaded lazily and may show honest placeholders
when source data is unavailable.

## Checks and production runs

```sh
npm run lint
npm run format:check
npm run typecheck
npm test
npm run build
npm run test:standalone
npm start
```

`npm start` prepares the standalone output and starts the server; it does not
apply migrations. Run `npm run db:migration:up` when a local database needs
upgrading.

Oxlint checks JavaScript and TypeScript, including React and Next.js rules.
Oxfmt formats the project; run `npm run lint:fix` or `npm run format` to apply
fixes. Both run independently of the Next.js build.

GitHub Actions runs formatting, linting, type checking, tests, and a production
build on pushes and pull requests. `npm test` discovers tests automatically,
including browser tests that start an isolated application with a temporary
database and mocked catalog and artwork services. On Linux, Playwright may
also require system libraries; `npx playwright install --with-deps chromium`
installs them.
