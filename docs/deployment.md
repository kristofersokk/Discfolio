# Docker deployment

With Docker and Docker Compose installed, start or restart the application:

```sh
docker compose up --build -d
```

The container applies pending database migrations before starting the
application. Back up existing data before deploying an image that adds
migrations. The optional `migrate` Compose service remains available for running
migrations manually:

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
