import { existsSync } from 'node:fs';
import { basename, dirname, extname, join } from 'node:path';
import { MikroORM, type Options } from '@mikro-orm/sqlite';
import { createDatabaseConfig, getDatabasePath } from './config.ts';

export type StartupMigrationOptions = {
    configDirectory?: string;
    /** Overrides merged into the configured migration options, for tests. */
    migrations?: Options['migrations'];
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

function backupPathFor(databasePath: string, now = new Date()) {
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
 * which writes a consistent copy even while other connections are open.
 */
export async function applyPendingMigrations({
    configDirectory,
    migrations,
}: StartupMigrationOptions = {}): Promise<StartupMigrationResult> {
    const config = createDatabaseConfig(configDirectory);
    const databasePath = getDatabasePath(configDirectory);
    const databaseExisted = existsSync(databasePath);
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
            backupPath = backupPathFor(databasePath);
            await orm.em
                .getConnection()
                .execute('vacuum into ?', [backupPath], 'run');
        }
        const applied = await orm.migrator.up();
        return { applied: applied.map(({ name }) => name), backupPath };
    } catch (error) {
        throw new MigrationFailedError(migration, backupPath, error);
    } finally {
        await orm.close();
    }
}

/**
 * The startup migration used by every launcher: applies pending migrations
 * and reports what happened. On failure it prints the failing migration, the
 * error and any backup path, and exits the process with status 1 so the
 * server never starts on a half-migrated database.
 */
export async function migrateDatabaseOnStartup(
    options: StartupMigrationOptions = {},
): Promise<StartupMigrationResult> {
    try {
        const result = await applyPendingMigrations(options);
        if (result.backupPath)
            console.info(`Database backed up to ${result.backupPath}`);
        console.info(
            `Database migrations complete (${result.applied.length} applied).`,
        );
        return result;
    } catch (error) {
        console.error(error instanceof Error ? error.message : error);
        if (error instanceof MigrationFailedError && error.backupPath)
            console.error(
                `The database backup made before migrating is kept at ${error.backupPath}`,
            );
        console.error('Discfolio did not start.');
        process.exit(1);
    }
}
