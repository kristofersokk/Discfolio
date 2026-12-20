# Docker deployment

With Docker and Docker Compose installed, start or restart the application:

```sh
docker compose up --build -d
```

The container applies pending database migrations before starting the
application, the same way `npm start` does: it backs up an existing database
beside it first and refuses to start if a migration fails. See
[Applying migrations on startup](database.md#applying-migrations-on-startup).
The optional `migrate` Compose service remains available for running
migrations manually, without a backup:

```sh
docker compose run --rm --build migrate
```

Open http://localhost:47183. Compose mounts the named `discfolio-config` volume
at `/config` in the container. SQLite uses `/config/discfolio.sqlite`, created
before the application starts. The volume persists across container
replacements and `docker compose down`; `docker compose down -v` deletes it and
its data.

If using a bind mount instead of the named volume, ensure it is writable by the
container's `node` user (UID 1000).
