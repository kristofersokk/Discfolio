# Edition-first collection reset

The prototype has a deliberate, one-time reset for the Edition-first model.
It is a standalone maintenance command; application startup, browsing,
catalog discovery, and refresh never run it.

## What the reset does

The command first creates a consistent SQLite backup beside the configured
database, then replaces the database with an empty one and explicitly applies
all available migrations. It deletes all saved Album metadata, Library and
Wishlist entries, Editions, catalog Releases and association corrections,
cached catalog data, artwork, and migration history. The reset marker is kept
beside the database so the command cannot be run a second time.

Upgrading an existing database with `npm run db:migration:up` is separate and
does not run this reset. Migration `009-create-edition-collection-model`
removes personal released-Format evidence and adds the Edition, Copy, and
Wishlist selection tables; it does not remove existing Library and Wishlist
entries.

## Run the one-time reset

Stop Discfolio and every other client using the database. The command refuses
to continue if there is no existing database or the reset marker already
exists.

```powershell
npm run db:reset-edition-first-collection
```

Check the displayed database path and destructive scope, then type
`reset edition-first collection`. The script makes a SQLite-consistent backup
with a `.before-edition-first-reset-<timestamp>.sqlite` name in the configured
database directory. It only deletes the database after the backup succeeds.
Keep the backup until the new database has been verified.

The command uses `DISCFOLIO_CONFIG_DIR` when set; otherwise it targets
`.data\discfolio.sqlite` under the project directory.

## Restore the backup

Stop the application and all database clients. Replace `<config-dir>` and
`<backup-file>` with the paths printed by the reset command. In PowerShell:

```powershell
$database = "<config-dir>\discfolio.sqlite"
Remove-Item "$database-wal", "$database-shm", "$database-journal" -Force -ErrorAction SilentlyContinue
Copy-Item -LiteralPath "<backup-file>" -Destination $database -Force
```

Start the application only after verifying that the restored file is the
intended backup. If it is being used with this application version, apply any
pending migrations explicitly with `npm run db:migration:up`. Restoring a
backup does not clear the one-time reset marker.
