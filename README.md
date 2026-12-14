# Discfolio

Discfolio aims to help track physical collections and find prices for LPs and CDs.
It is currently a Next.js and Tailwind CSS application scaffold; collection
tracking and price search have not been implemented yet.

## Requirements

- Node.js 26 and npm

## Local development

```sh
npm ci
npm run dev
```

Open http://localhost:47183. The backend health endpoint is available at
http://localhost:47183/api/health. Set `PORT` to override the local default.

To check, test, and run a production build:

```sh
npm run typecheck
npm test
npm run build
npm start
```

For local production runs, `npm start` copies `public` and `.next/static` into
the standalone output before starting the server.

## Docker

With Docker and Docker Compose installed:

```sh
docker compose up --build -d
```

Open http://localhost:47183. Compose mounts the named `discfolio-config` volume
at `/config` in the container. SQLite uses `/config/discfolio.sqlite`, created
when the health endpoint is first accessed. The volume persists across
container replacements and `docker compose down`; `docker compose down -v`
deletes it and its data.

For local development, the database defaults to `.data/discfolio.sqlite` in the
project directory. Set `DISCFOLIO_CONFIG_DIR` to use another directory. If
using a bind mount instead of the named volume, ensure it is writable by the
container's `node` user (UID 1000).

SQLite uses Node.js's built-in `node:sqlite` module, which is a release
candidate in Node.js 26 and may emit an experimental warning.
