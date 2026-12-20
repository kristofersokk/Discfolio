import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { Migration } from '@mikro-orm/migrations';
import { MikroORM } from '@mikro-orm/sqlite';
import { createDatabaseConfig } from '@/db/config';
import { applyPendingMigrations } from '@/db/startup-migration';

class CreateRecords extends Migration {
    override up(): void {
        this.addSql('create table `records` (`value` text not null);');
        this.addSql("insert into `records` values ('kept');");
    }
}

class CreateNotes extends Migration {
    override up(): void {
        this.addSql('create table `notes` (`value` text not null);');
    }
}

const createRecords = { name: '001-create-records', class: CreateRecords };
const createNotes = { name: '002-create-notes', class: CreateNotes };

function migrationsList(...list: (typeof createRecords)[]) {
    return { snapshot: false, migrationsList: list };
}

function withConfigDirectory(run: (directory: string) => Promise<void>) {
    return async () => {
        const directory = mkdtempSync(join(tmpdir(), 'discfolio-startup-'));
        try {
            await run(directory);
        } finally {
            rmSync(directory, { recursive: true, force: true });
        }
    };
}

function backups(directory: string) {
    return readdirSync(directory).filter((name) => name.includes('backup'));
}

async function tables(databasePath: string) {
    const config = createDatabaseConfig(join(databasePath, '..'));
    const orm = await MikroORM.init({ ...config, dbName: databasePath });
    try {
        const rows = await orm.em
            .getConnection()
            .execute<{ name: string }[]>(
                "select name from sqlite_master where type = 'table' and name in ('records', 'notes') order by name",
            );
        return rows.map(({ name }) => name);
    } finally {
        await orm.close();
    }
}

test(
    'startup creates and fully migrates a database in a fresh configuration directory without a backup',
    withConfigDirectory(async (directory) => {
        const migrationFiles = readdirSync('migrations')
            .filter((name) => name.endsWith('.ts'))
            .map((name) => name.replace(/\.ts$/u, ''));

        const result = await applyPendingMigrations({
            configDirectory: directory,
            migrations: { snapshot: false },
        });

        assert.ok(existsSync(join(directory, 'discfolio.sqlite')));
        assert.deepEqual(result.applied, migrationFiles);
        assert.equal(result.backupPath, undefined);
        assert.deepEqual(backups(directory), []);
    }),
);

test(
    'startup backs up an existing database once before applying a pending migration',
    withConfigDirectory(async (directory) => {
        await applyPendingMigrations({
            configDirectory: directory,
            migrations: migrationsList(createRecords),
        });
        assert.deepEqual(backups(directory), []);

        const result = await applyPendingMigrations({
            configDirectory: directory,
            migrations: migrationsList(createRecords, createNotes),
        });

        assert.deepEqual(result.applied, ['002-create-notes']);
        assert.equal(backups(directory).length, 1);
        const [backup] = backups(directory);
        assert.ok(backup);
        assert.equal(result.backupPath, join(directory, backup));
        assert.match(backup, /^discfolio-backup-\d{8}T\d{9}Z\.sqlite$/u);
        assert.deepEqual(await tables(join(directory, backup)), ['records']);
        assert.deepEqual(await tables(join(directory, 'discfolio.sqlite')), [
            'notes',
            'records',
        ]);
    }),
);

test(
    'startup makes no backup when no migration is pending',
    withConfigDirectory(async (directory) => {
        await applyPendingMigrations({
            configDirectory: directory,
            migrations: migrationsList(createRecords),
        });

        const result = await applyPendingMigrations({
            configDirectory: directory,
            migrations: migrationsList(createRecords),
        });

        assert.deepEqual(result, { applied: [], backupPath: undefined });
        assert.deepEqual(backups(directory), []);
    }),
);

test(
    'a failing migration stops startup with a non-zero exit, names the migration and keeps the backup',
    withConfigDirectory(async (directory) => {
        await applyPendingMigrations({
            configDirectory: directory,
            migrations: migrationsList(createRecords),
        });
        const startup = `
            import { Migration } from '@mikro-orm/migrations';
            import { migrateDatabaseOnStartup } from ${JSON.stringify(
                pathToFileURL('src/db/startup-migration.ts').href,
            )};
            class Broken extends Migration {
                up() { this.addSql('create table records (value text);'); }
            }
            await migrateDatabaseOnStartup({
                configDirectory: ${JSON.stringify(directory)},
                migrations: {
                    snapshot: false,
                    migrationsList: [
                        { name: '001-create-records', class: Migration },
                        { name: '002-break-records', class: Broken },
                    ],
                },
            });
            console.log('server would start');
        `;

        const result = spawnSync(
            process.execPath,
            ['--input-type=module', '--eval', startup],
            { encoding: 'utf8' },
        );

        assert.notEqual(result.status, 0);
        assert.doesNotMatch(result.stdout, /server would start/u);
        assert.match(result.stderr, /002-break-records/u);
        assert.match(result.stderr, /already exists/u);
        const [backup] = backups(directory);
        assert.ok(backup);
        assert.equal(backups(directory).length, 1);
        assert.ok(result.stderr.includes(join(directory, backup)));
        assert.deepEqual(await tables(join(directory, 'discfolio.sqlite')), [
            'records',
        ]);
    }),
);
