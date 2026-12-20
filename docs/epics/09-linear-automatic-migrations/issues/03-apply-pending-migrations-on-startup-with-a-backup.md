# 03: Apply pending migrations on startup, with a backup

**Type:** implementation

**What to build:** `npm run dev`, `npm start` and the Docker image all apply pending migrations before the server starts, through the same code path. A fresh configuration directory gets a created and fully migrated database. When an existing database has pending migrations, a consistent timestamped SQLite backup is made beside it first and its path is printed. A failing migration stops startup with a non-zero exit, names the migration and keeps the backup.

**Blocked by:** None (can start immediately). Epic 08 must be resolved first.

**Status:** ready-for-agent

- [ ] The server launcher used by `npm run dev` and `npm start` opens the configured database and applies pending migrations before Next.js starts; Docker uses the same path.
- [ ] Backup only when the database file exists and at least one migration is pending, named with the database's name and a timestamp, made with SQLite's consistent backup; print its path; never prune.
- [ ] On failure, print the failing migration and the error, exit non-zero and leave the backup.
- [ ] `db:migration:up` stays available.
- [ ] Tests start the real launcher or migrator against a temporary configuration directory: fresh directory creates and migrates with no backup; a pending migration makes exactly one backup and migrates; nothing pending makes no backup; a failing migration exits non-zero.
- [ ] Development and database docs: first start creates and migrates the database; the separate "apply migrations before dev" step is gone.
