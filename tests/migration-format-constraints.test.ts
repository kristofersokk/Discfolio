import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { Migration } from '@mikro-orm/migrations';
import { MikroORM } from '@mikro-orm/sqlite';
import { createDatabaseConfig } from '@/db/config';
import { Migration001CreateSchema } from '@migrations/001-create-schema';

type GeneratedMigration = new (
    ...args: ConstructorParameters<typeof Migration>
) => Migration;

function migrationClass(value: unknown): GeneratedMigration {
    if (typeof value !== 'function' || !(value.prototype instanceof Migration))
        throw new Error('Generated file did not export a migration class.');
    return value as GeneratedMigration;
}

// The baseline with some columns nullable that the entities require, so that a
// generated migration has to rebuild the tables that hold them.
class LooserBaseline extends Migration001CreateSchema {
    override addSql(sql: Parameters<Migration['addSql']>[0]): void {
        super.addSql(
            typeof sql === 'string'
                ? sql.replace(
                      /(`(?:kind|edition_id)` text|`formats` json) not null,/gu,
                      '$1 null,',
                  )
                : sql,
        );
    }
}

test('generated table rebuilds preserve edition and format constraints', async () => {
    const directory = mkdtempSync(
        join(tmpdir(), 'discfolio-format-constraints-'),
    );
    symlinkSync(
        join(process.cwd(), 'node_modules'),
        join(directory, 'node_modules'),
        'junction',
    );
    const migrationDirectory = join(directory, 'generated');
    const config = createDatabaseConfig(directory);
    const orm = await MikroORM.init({
        ...config,
        migrations: {
            ...config.migrations,
            snapshot: false,
            migrationsList: [
                { name: '001-create-schema', class: LooserBaseline },
            ],
        },
    });
    try {
        await orm.migrator.up();
        await orm.em
            .getConnection()
            .execute(
                'insert into saved_albums (id, title, artist, credits) values (?, ?, ?, ?)',
                ['existing-album', 'Existing album', 'Existing artist', '[]'],
            );
        await orm.em
            .getConnection()
            .execute(
                "insert into editions (id, album_id, kind, name) values (?, ?, 'unknown', 'Unknown edition')",
                ['model-edition', 'existing-album'],
            );
        await orm.em
            .getConnection()
            .execute(
                'insert into catalog_releases (id, album_id, title, formats) values (?, ?, ?, ?)',
                ['model-release', 'existing-album', 'Model release', '["cd"]'],
            );
        await orm.em
            .getConnection()
            .execute(
                'insert into copies (id, album_id, edition_id, release_id, format) values (?, ?, ?, ?, ?)',
                [
                    'model-copy',
                    'existing-album',
                    'model-edition',
                    'model-release',
                    null,
                ],
            );
        await orm.em
            .getConnection()
            .execute(
                'insert into wishlist_selections (id, album_id, edition_id, release_id, formats) values (?, ?, ?, ?, ?)',
                ['model-wish', 'existing-album', 'model-edition', null, '[]'],
            );
        const generated = await orm.migrator.create(
            migrationDirectory,
            false,
            false,
            'preserve-format-constraints',
        );

        const up = generated.code
            .slice(
                generated.code.indexOf('override up'),
                generated.code.indexOf('override down'),
            )
            .replaceAll('\\`', '`');
        const down = generated.code
            .slice(generated.code.indexOf('override down'))
            .replaceAll('\\`', '`');
        const tableSql = (migration: string, table: string) => {
            const start = migration.indexOf(
                `create table \`${table}__temp_alter\` `,
            );
            assert.notEqual(
                start,
                -1,
                `Expected a generated rebuild for ${table}.`,
            );
            const end = migration.indexOf('`);', start);
            assert.notEqual(end, -1);
            return migration.slice(start, end);
        };
        for (const migration of [up, down]) {
            assert.match(
                tableSql(migration, 'editions'),
                /check.*kind.*standard.*unknown/u,
            );
            assert.match(
                tableSql(migration, 'copies'),
                /check.*format.*vinyl.*cd.*digital.*cassette.*format.*not null/u,
            );
            assert.match(
                tableSql(migration, 'wishlist_selections'),
                /json_valid.*json_type/u,
            );
            assert.match(
                tableSql(migration, 'wishlist_selections'),
                /check.*release_id.*is null.*edition_id.*is not null/u,
            );
        }

        const className = /export class (\w+)/u.exec(generated.code)?.[1];
        assert.ok(className);
        const generatedModule = await import(
            pathToFileURL(join(migrationDirectory, generated.fileName)).href
        );
        const generatedMigration = migrationClass(generatedModule[className]);
        const upgraded = await MikroORM.init({
            ...config,
            migrations: {
                ...config.migrations,
                snapshot: false,
                migrationsList: [
                    {
                        name: generated.fileName.replace(/\.ts$/u, ''),
                        class: generatedMigration,
                    },
                ],
            },
        });
        try {
            await upgraded.migrator.up();
            const connection = upgraded.em.getConnection();
            const edition = await connection.execute(
                'select kind from editions where id = ?',
                ['model-edition'],
            );
            const copy = await connection.execute(
                'select format, release_id from copies where id = ?',
                ['model-copy'],
            );
            const selection = await connection.execute(
                'select formats from wishlist_selections where id = ?',
                ['model-wish'],
            );
            assert.deepEqual(edition[0], { kind: 'unknown' });
            assert.deepEqual(copy[0], {
                format: null,
                release_id: 'model-release',
            });
            assert.deepEqual(selection[0], { formats: '[]' });
            await assert.rejects(
                connection.execute(
                    "insert into editions (id, album_id, kind, name) values (?, ?, 'deluxe', 'Deluxe edition')",
                    ['invalid-kind', 'existing-album'],
                ),
                /check constraint failed/iu,
            );
            await assert.rejects(
                connection.execute(
                    'insert into copies (id, album_id, edition_id, release_id, format) values (?, ?, ?, ?, ?)',
                    [
                        'invalid-copy-format',
                        'existing-album',
                        'model-edition',
                        null,
                        'streaming',
                    ],
                ),
                /check constraint failed/iu,
            );
            await assert.rejects(
                connection.execute(
                    'insert into wishlist_selections (id, album_id, edition_id, release_id, formats) values (?, ?, ?, ?, ?)',
                    [
                        'invalid-wish-formats',
                        'existing-album',
                        'model-edition',
                        null,
                        '{}',
                    ],
                ),
                /check constraint failed/iu,
            );
            const next = await upgraded.migrator.create(
                migrationDirectory,
                false,
                false,
                'nothing-left',
            );
            assert.deepEqual(next.diff.up, []);
        } finally {
            await upgraded.close();
        }
    } finally {
        await orm.close();
        rmSync(directory, { recursive: true, force: true });
    }
});

test('generated migrations leave catalog releases and cached artwork unchanged', async () => {
    const directory = mkdtempSync(join(tmpdir(), 'discfolio-cache-migration-'));
    const migrationsDirectory = join(directory, 'migrations');
    cpSync(join(process.cwd(), 'migrations'), migrationsDirectory, {
        recursive: true,
    });
    rmSync(join(migrationsDirectory, '.snapshot-discfolio.sqlite.json'), {
        force: true,
    });
    symlinkSync(
        join(process.cwd(), 'node_modules'),
        join(directory, 'node_modules'),
        'junction',
    );
    const config = createDatabaseConfig(directory);
    const orm = await MikroORM.init({
        ...config,
        migrations: {
            ...config.migrations,
            emit: 'ts',
            path: migrationsDirectory,
            pathTs: migrationsDirectory,
            snapshot: true,
        },
    });
    try {
        await orm.migrator.up();
        const connection = orm.em.getConnection();
        await connection.execute(
            'insert into saved_albums (id, title, artist, credits) values (?, ?, ?, ?)',
            ['saved-album', 'Saved album', 'Saved artist', '[]'],
        );
        await connection.execute(
            'insert into catalog_releases (id, album_id, title, status, date, country, formats, uncertain, edition_id) values (?, ?, ?, ?, ?, ?, ?, ?, ?)',
            [
                'catalog-release',
                'saved-album',
                'Saved release',
                'Official',
                '2001',
                'US',
                '["vinyl"]',
                0,
                null,
            ],
        );
        await connection.execute(
            'insert into cached_artwork (source, content_type, data) values (?, ?, ?)',
            ['group:saved-album', 'image/jpeg', 'cached-image-data'],
        );

        const generated = await orm.migrator.create(
            join(directory, 'generated'),
            false,
            false,
            'investigate-cache-table-rebuilds',
        );

        assert.doesNotMatch(
            generated.code,
            /(?:alter|drop|create)\s+table\s+`catalog_releases`/iu,
        );
        assert.doesNotMatch(
            generated.code,
            /(?:alter|drop|create)\s+table\s+`cached_artwork`/iu,
        );
        const release = await connection.execute(
            'select id, album_id, title from catalog_releases where id = ?',
            ['catalog-release'],
        );
        const artwork = await connection.execute(
            'select source, data from cached_artwork where source = ?',
            ['group:saved-album'],
        );
        assert.deepEqual(release[0], {
            id: 'catalog-release',
            album_id: 'saved-album',
            title: 'Saved release',
        });
        assert.deepEqual(artwork[0], {
            source: 'group:saved-album',
            data: 'cached-image-data',
        });
    } finally {
        await orm.close();
        rmSync(directory, { recursive: true, force: true });
    }
});
