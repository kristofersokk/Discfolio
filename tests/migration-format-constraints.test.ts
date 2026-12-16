import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { Migration } from '@mikro-orm/migrations';
import { MikroORM } from '@mikro-orm/sqlite';
import { createDatabaseConfig } from '../src/db/config.ts';

type GeneratedMigration = new (
    ...args: ConstructorParameters<typeof Migration>
) => Migration;

function migrationClass(value: unknown): GeneratedMigration {
    if (typeof value !== 'function' || !(value.prototype instanceof Migration))
        throw new Error('Generated file did not export a migration class.');
    return value as GeneratedMigration;
}

test('generated table rebuilds preserve edition format constraints', async () => {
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
        migrations: { ...config.migrations, snapshot: false },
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
                'insert into standard_editions (album_id, formats) values (?, ?)',
                ['existing-album', '["vinyl"]'],
            );
        await orm.em
            .getConnection()
            .execute(
                'insert into wishlist_entries (album_id, formats) values (?, ?)',
                ['existing-album', '[]'],
            );
        await orm.em
            .getConnection()
            .execute(
                'insert into named_editions (id, album_id, name, normalized_name, library_formats, wishlist_formats) values (?, ?, ?, ?, ?, ?)',
                [
                    'existing-edition',
                    'existing-album',
                    'Deluxe',
                    'deluxe',
                    '["cd"]',
                    '[]',
                ],
            );
        await orm.em
            .getConnection()
            .execute(
                'insert into editions (id, album_id, name, normalized_name, is_standard) values (?, ?, ?, ?, ?)',
                ['model-edition', 'existing-album', 'Model', 'model', 0],
            );
        await orm.em
            .getConnection()
            .execute(
                'insert into editions (id, album_id, name, normalized_name, is_standard) values (?, ?, ?, ?, ?)',
                ['model-standard', 'existing-album', null, '', 1],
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
        await orm.em
            .getConnection()
            .execute(
                'alter table standard_editions add column review_marker text',
            );
        await orm.em
            .getConnection()
            .execute(
                'alter table wishlist_entries add column review_marker text',
            );
        await orm.em
            .getConnection()
            .execute(
                'alter table named_editions add column review_marker text',
            );
        await orm.em
            .getConnection()
            .execute('alter table editions add column review_marker text');
        await orm.em
            .getConnection()
            .execute('alter table copies add column review_marker text');
        await orm.em
            .getConnection()
            .execute(
                'alter table wishlist_selections add column review_marker text',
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
                tableSql(migration, 'standard_editions'),
                /json_valid.*json_type.*json_array_length/u,
            );
            assert.match(
                tableSql(migration, 'wishlist_entries'),
                /json_valid.*json_type/u,
            );
            assert.match(
                tableSql(migration, 'named_editions'),
                /library_formats.*json_array_length.*wishlist_formats.*json_type/u,
            );
            assert.match(
                tableSql(migration, 'editions'),
                /check.*is_standard.*normalized_name.*length/u,
            );
            assert.match(
                tableSql(migration, 'copies'),
                /edition_id.*release_id.*check.*format.*vinyl.*cd.*digital.*cassette.*format.*not null/u,
            );
            assert.match(
                tableSql(migration, 'wishlist_selections'),
                /edition_id.*release_id.*json_valid.*json_type/u,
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
            const standard = await connection.execute(
                'select formats from standard_editions where album_id = ?',
                ['existing-album'],
            );
            const wishlist = await connection.execute(
                'select formats from wishlist_entries where album_id = ?',
                ['existing-album'],
            );
            const named = await connection.execute(
                'select library_formats, wishlist_formats from named_editions where id = ?',
                ['existing-edition'],
            );
            const edition = await connection.execute(
                'select name, normalized_name from editions where id = ?',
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
            assert.deepEqual(standard[0], { formats: '["vinyl"]' });
            assert.deepEqual(wishlist[0], { formats: '[]' });
            assert.deepEqual(named[0], {
                library_formats: '["cd"]',
                wishlist_formats: '[]',
            });
            assert.deepEqual(edition[0], {
                name: 'Model',
                normalized_name: 'model',
            });
            assert.deepEqual(copy[0], {
                format: null,
                release_id: 'model-release',
            });
            assert.deepEqual(selection[0], { formats: '[]' });
            await assert.rejects(
                connection.execute(
                    "update standard_editions set formats = '[]' where album_id = ?",
                    ['existing-album'],
                ),
                /check constraint failed/iu,
            );
            await assert.rejects(
                connection.execute(
                    "update wishlist_entries set formats = '{}' where album_id = ?",
                    ['existing-album'],
                ),
                /check constraint failed/iu,
            );
            await assert.rejects(
                connection.execute(
                    "update named_editions set library_formats = '[]' where id = ?",
                    ['existing-edition'],
                ),
                /check constraint failed/iu,
            );
            await assert.rejects(
                connection.execute(
                    "update named_editions set wishlist_formats = '{}' where id = ?",
                    ['existing-edition'],
                ),
                /check constraint failed/iu,
            );
            await assert.rejects(
                connection.execute(
                    'insert into editions (id, album_id, name, normalized_name, is_standard) values (?, ?, ?, ?, ?)',
                    [
                        'invalid-standard',
                        'existing-album',
                        'Standard',
                        'standard',
                        1,
                    ],
                ),
                /check constraint failed/iu,
            );
            await assert.rejects(
                connection.execute(
                    'insert into editions (id, album_id, name, normalized_name, is_standard) values (?, ?, ?, ?, ?)',
                    ['duplicate-standard', 'existing-album', null, '', 1],
                ),
                /unique constraint failed/iu,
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
            'insert into catalog_releases (id, album_id, title, status, date, country, formats, uncertain, edition_id, standard) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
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
                1,
            ],
        );
        await connection.execute(
            'insert into cached_artwork (album_id, source, content_type, data) values (?, ?, ?, ?)',
            ['saved-album', 'cover', 'image/jpeg', 'cached-image-data'],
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
            'select album_id, source, data from cached_artwork where album_id = ?',
            ['saved-album'],
        );
        assert.deepEqual(release[0], {
            id: 'catalog-release',
            album_id: 'saved-album',
            title: 'Saved release',
        });
        assert.deepEqual(artwork[0], {
            album_id: 'saved-album',
            source: 'cover',
            data: 'cached-image-data',
        });
    } finally {
        await orm.close();
        rmSync(directory, { recursive: true, force: true });
    }
});
