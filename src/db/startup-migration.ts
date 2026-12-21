import { statSync } from 'node:fs';
import { basename, dirname, extname, join } from 'node:path';
import { MikroORM, type Options } from '@mikro-orm/sqlite';
import { createDatabaseConfig, getDatabasePath } from './config.ts';

export type StartupMigrationOptions = {
    configDirectory?: string;
    /** Overrides merged into the configured migration options, for tests. */
    migrations?: Options['migrations'];
    /** The time stamped into the backup's name, for tests. */
    now?: Date;
};

export type StartupMigrationResult = {
    applied: string[];
    /** Where the database was backed up, or undefined when no backup was made. */
    backupPath: string | undefined;
};

// Node.js loads this file with type stripping in Docker, so it avoids
// TypeScript-only syntax such as parameter properties.
export class MigrationFailedError extends Error {
    readonly migration: string | undefined;
    readonly backupPath: string | undefined;

    constructor(
        migration: string | undefined,
        backupPath: string | undefined,
        cause: unknown,
    ) {
        const reason = cause instanceof Error ? cause.message : String(cause);
        super(
            migration
                ? `Migration ${migration} failed: ${reason}`
                : `Database migration failed: ${reason}`,
            { cause },
        );
        this.name = 'MigrationFailedError';
        this.migration = migration;
        this.backupPath = backupPath;
    }
}

export class BackupFailedError extends Error {
    readonly backupPath: string;

    constructor(databasePath: string, backupPath: string, cause: unknown) {
        const reason = cause instanceof Error ? cause.message : String(cause);
        super(
            `Could not back up ${databasePath} to ${backupPath} before migrating: ${reason}. No migration was applied.`,
            { cause },
        );
        this.name = 'BackupFailedError';
        this.backupPath = backupPath;
    }
}

/** The line printed after a backup was made before migrating. */
export function backupMadeMessage(backupPath: string) {
    return `Database backed up to ${backupPath}`;
}

/** The line printed when migrating failed after a backup was made. */
export function backupKeptMessage(backupPath: string) {
    return `The database backup made before migrating is kept at ${backupPath}`;
}

/** A missing or zero-byte file is a new database: it has nothing to back up. */
export function isNewDatabase(databasePath: string) {
    return (statSync(databasePath, { throwIfNoEntry: false })?.size ?? 0) === 0;
}

/**
 * Prints a failed backup or migration and any backup kept from before it.
 * Returns false for any other error, which the caller should rethrow.
 */
export function reportMigrationFailure(error: unknown): boolean {
    if (error instanceof BackupFailedError) {
        console.error(error.message);
        return true;
    }
    if (!(error instanceof MigrationFailedError)) return false;
    console.error(error.message);
    if (error.backupPath) console.error(backupKeptMessage(error.backupPath));
    return true;
}

function backupPathFor(databasePath: string, now: Date) {
    const extension = extname(databasePath);
    const name = basename(databasePath, extension);
    // 2026-12-21T10:30:00.123Z becomes 20261221T103000123Z.
    const timestamp = now.toISOString().replace(/[-:.]/gu, '');
    return join(
        dirname(databasePath),
        `${name}-backup-${timestamp}${extension}`,
    );
}

/**
 * Opens the database in the configuration directory, creating it if needed,
 * and applies pending migrations. An existing database with pending
 * migrations is first backed up beside itself with SQLite's `VACUUM INTO`,
 * which writes a consistent copy even while other connections are open. A
 * failed backup throws `BackupFailedError` before any migration runs; a failed
 * migration throws `MigrationFailedError`.
 */
export async function applyPendingMigrations({
    configDirectory,
    migrations,
    now = new Date(),
}: StartupMigrationOptions = {}): Promise<StartupMigrationResult> {
    const config = createDatabaseConfig(configDirectory);
    const databasePath = getDatabasePath(configDirectory);
    const databaseExisted = !isNewDatabase(databasePath);
    const orm = await MikroORM.init({
        ...config,
        migrations: { ...config.migrations, ...migrations },
    });
    let backupPath: string | undefined;
    let migration: string | undefined;
    orm.migrator.on('migrating', ({ name }) => {
        migration = name;
    });
    try {
        if (databaseExisted && (await orm.migrator.getPending()).length > 0) {
            const target = backupPathFor(databasePath, now);
            try {
                await orm.em
                    .getConnection()
                    .execute('vacuum into ?', [target], 'run');
            } catch (error) {
                throw new BackupFailedError(databasePath, target, error);
            }
            backupPath = target;
        }
        const applied = await orm.migrator.up();
        return { applied: applied.map(({ name }) => name), backupPath };
    } catch (error) {
        if (error instanceof BackupFailedError) throw error;
        throw new MigrationFailedError(migration, backupPath, error);
    } finally {
        await orm.close();
    }
}

/**
 * The startup migration used by every launcher: applies pending migrations
 * and reports what happened. On failure it prints the failing migration or
 * backup, the error and any backup kept, and returns false. The launcher then
 * sets a non-zero exit code and does not start the server, so it never runs
 * on a half-migrated database. Leaving the exit to Node, rather than calling
 * `process.exit`, lets the error output finish writing first.
 */
export async function migrateDatabaseOnStartup(
    options: StartupMigrationOptions = {},
): Promise<boolean> {
    try {
        const result = await applyPendingMigrations(options);
        if (result.backupPath)
            console.info(backupMadeMessage(result.backupPath));
        console.info(
            `Database migrations complete (${result.applied.length} applied).`,
        );
        return true;
    } catch (error) {
        if (!reportMigrationFailure(error))
            console.error(error instanceof Error ? error.message : error);
        console.error('Discfolio did not start.');
        return false;
    }
}
