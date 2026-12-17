import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { existsSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { MikroORM } from '@mikro-orm/sqlite';
import { createDatabaseConfig } from '../src/db/config.ts';
import {
    CatalogReleaseEntity,
    CopyEntity,
    EditionEntity,
    WishlistSelectionEntity,
} from '../src/db/entities.ts';
import { listCatalogReleases } from '../src/library/editions.ts';

function columnNames(rows: unknown[]): string[] {
    return rows.map((row) => {
        if (
            typeof row !== 'object' ||
            row === null ||
            !('name' in row) ||
            typeof row.name !== 'string'
        )
            throw new Error('SQLite returned an invalid table definition.');
        return row.name;
    });
}

test('the append-only model separates Editions, catalog Releases, Copies and wishes', async () => {
    const directory = mkdtempSync(
        join(process.cwd(), '.scratch', 'collection-model-'),
    );
    const config = createDatabaseConfig(directory);
    const orm = await MikroORM.init({
        ...config,
        migrations: { ...config.migrations, snapshot: false },
    });

    test('startup and catalog refresh preserve Copies and independent Wishlist selections', async () => {
        const directory = mkdtempSync(
            join(process.cwd(), '.scratch', 'collection-model-refresh-'),
        );
        const previousDirectory = process.env.DISCFOLIO_CONFIG_DIR;
        const previousCatalog = process.env.DISCFOLIO_MUSICBRAINZ_URL;
        const albumId = '00000000-0000-0000-0000-000000000001';
        const editionId = '00000000-0000-0000-0000-000000000002';
        const releaseId = '00000000-0000-4000-8000-000000000003';
        const catalog = createServer((_request, response) => {
            response.setHeader('Content-Type', 'application/json');
            response.end(
                JSON.stringify({
                    count: 1,
                    releases: [
                        {
                            id: releaseId,
                            title: 'Updated issuing',
                            status: 'Official',
                            date: '2002',
                            country: 'US',
                            media: [{ format: 'Vinyl' }],
                        },
                    ],
                }),
            );
        });

        test('the one-time reset backs up, requires confirmation, and runs migrations explicitly', async () => {
            const directory = mkdtempSync(
                join(process.cwd(), '.scratch', 'collection-model-reset-'),
            );
            const config = createDatabaseConfig(directory);
            const orm = await MikroORM.init({
                ...config,
                migrations: { ...config.migrations, snapshot: false },
            });
            const script = fileURLToPath(
                new URL(
                    '../scripts/reset-edition-first-collection.mjs',
                    import.meta.url,
                ),
            );
            const environment = {
                ...process.env,
                DISCFOLIO_CONFIG_DIR: directory,
            };

            try {
                await orm.migrator.up();
                await orm.em
                    .getConnection()
                    .execute(
                        'insert into saved_albums (id, title, artist, credits) values (?, ?, ?, ?)',
                        ['album-id', 'Album', 'Artist', '[]'],
                    );
                await orm.em
                    .getConnection()
                    .execute(
                        'insert into editions (id, album_id, name, normalized_name, is_standard) values (?, ?, ?, ?, ?)',
                        ['edition-id', 'album-id', 'Deluxe', 'deluxe', 0],
                    );
                await orm.em
                    .getConnection()
                    .execute(
                        'insert into copies (id, album_id, edition_id, release_id, format) values (?, ?, ?, ?, ?)',
                        ['copy-id', 'album-id', 'edition-id', null, 'cd'],
                    );
            } finally {
                await orm.close();
            }

            try {
                const cancelled = spawnSync(process.execPath, [script], {
                    cwd: process.cwd(),
                    env: environment,
                    input: 'no\n',
                    encoding: 'utf8',
                });
                assert.equal(cancelled.status, 1, cancelled.stderr);
                assert.equal(
                    existsSync(join(directory, 'discfolio.sqlite')),
                    true,
                );

                const confirmed = spawnSync(process.execPath, [script], {
                    cwd: process.cwd(),
                    env: environment,
                    input: 'reset edition-first collection\n',
                    encoding: 'utf8',
                });
                assert.equal(confirmed.status, 0, confirmed.stderr);
                assert.match(confirmed.stdout, /backup retained/iu);
                const backups = readdirSync(directory).filter((name) =>
                    name.includes('.before-edition-first-reset-'),
                );
                assert.equal(backups.length, 1);
                const marker = join(
                    directory,
                    'discfolio.sqlite.edition-first-reset-complete',
                );
                assert.equal(existsSync(marker), true);

                const fresh = await MikroORM.init({
                    ...config,
                    migrations: { ...config.migrations, snapshot: false },
                });
                try {
                    assert.deepEqual(
                        await fresh.em
                            .getConnection()
                            .execute(
                                'select count(*) as count from saved_albums',
                            ),
                        [{ count: 0 }],
                    );
                    assert.deepEqual(
                        await fresh.em
                            .getConnection()
                            .execute('select count(*) as count from copies'),
                        [{ count: 0 }],
                    );
                } finally {
                    await fresh.close();
                }

                const repeated = spawnSync(process.execPath, [script], {
                    cwd: process.cwd(),
                    env: environment,
                    input: 'reset edition-first collection\n',
                    encoding: 'utf8',
                });
                assert.equal(repeated.status, 1);
                assert.match(repeated.stderr, /already completed/iu);
            } finally {
                rmSync(directory, { recursive: true, force: true });
            }
        });
        catalog.listen(0, '127.0.0.1');
        await once(catalog, 'listening');
        const address = catalog.address();
        assert.ok(address && typeof address !== 'string');
        process.env.DISCFOLIO_CONFIG_DIR = directory;
        process.env.DISCFOLIO_MUSICBRAINZ_URL = `http://127.0.0.1:${address.port}/`;

        try {
            const databaseConfig = createDatabaseConfig(directory);
            const config = {
                ...databaseConfig,
                migrations: {
                    ...databaseConfig.migrations,
                    snapshot: false,
                },
            };
            const initialized = await MikroORM.init(config);
            try {
                await initialized.migrator.up();
                const connection = initialized.em.getConnection();
                await connection.execute(
                    'insert into saved_albums (id, title, artist, credits) values (?, ?, ?, ?)',
                    [albumId, 'Album', 'Artist', '[]'],
                );
                await connection.execute(
                    'insert into editions (id, album_id, name, normalized_name, is_standard) values (?, ?, ?, ?, ?)',
                    [editionId, albumId, 'Deluxe', 'deluxe', 0],
                );
                await connection.execute(
                    'insert into catalog_releases (id, album_id, title, status, date, country, formats, uncertain, edition_id, standard) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
                    [
                        releaseId,
                        albumId,
                        'Original issuing',
                        'Official',
                        '2001',
                        'US',
                        '["cd"]',
                        0,
                        editionId,
                        0,
                    ],
                );
                await connection.execute(
                    'insert into copies (id, album_id, edition_id, release_id, format) values (?, ?, ?, ?, ?)',
                    ['copy-id', albumId, editionId, releaseId, null],
                );
                await connection.execute(
                    'insert into wishlist_selections (id, album_id, edition_id, release_id, formats) values (?, ?, ?, ?, ?)',
                    ['wish-id', albumId, null, releaseId, '[]'],
                );
            } finally {
                await initialized.close();
            }

            const started = await MikroORM.init(config);
            try {
                assert.deepEqual(
                    await started.em
                        .getConnection()
                        .execute('select count(*) as count from copies'),
                    [{ count: 1 }],
                );
            } finally {
                await started.close();
            }

            await listCatalogReleases(albumId, 0, true);

            const refreshed = await MikroORM.init(config);
            try {
                const connection = refreshed.em.getConnection();
                const copy = await connection.execute(
                    'select id, format, release_id from copies where id = ?',
                    ['copy-id'],
                );
                const wish = await connection.execute(
                    'select id, release_id, formats from wishlist_selections where id = ?',
                    ['wish-id'],
                );
                const release = await connection.execute(
                    'select formats from catalog_releases where id = ?',
                    [releaseId],
                );
                assert.deepEqual(copy[0], {
                    id: 'copy-id',
                    format: null,
                    release_id: releaseId,
                });
                assert.deepEqual(wish[0], {
                    id: 'wish-id',
                    release_id: releaseId,
                    formats: '[]',
                });
                assert.deepEqual(release[0], { formats: '["vinyl"]' });
            } finally {
                await refreshed.close();
            }
        } finally {
            if (previousDirectory === undefined)
                delete process.env.DISCFOLIO_CONFIG_DIR;
            else process.env.DISCFOLIO_CONFIG_DIR = previousDirectory;
            if (previousCatalog === undefined)
                delete process.env.DISCFOLIO_MUSICBRAINZ_URL;
            else process.env.DISCFOLIO_MUSICBRAINZ_URL = previousCatalog;
            await new Promise<void>((resolve, reject) =>
                catalog.close((error) => (error ? reject(error) : resolve())),
            );
            rmSync(directory, { recursive: true, force: true });
        }
    });

    try {
        await orm.migrator.up({ to: '008-bind-refresh-progress' });
        const connection = orm.em.getConnection();
        await connection.execute(
            'insert into saved_albums (id, title, artist, credits, user_formats) values (?, ?, ?, ?, ?)',
            ['album-id', 'Album', 'Artist', '[]', '["vinyl"]'],
        );
        await connection.execute(
            'insert into standard_editions (album_id, formats) values (?, ?)',
            ['album-id', '["cd"]'],
        );
        await connection.execute(
            'insert into named_editions (id, album_id, name, normalized_name, library_formats, wishlist_formats, user_formats) values (?, ?, ?, ?, ?, ?, ?)',
            [
                'named-edition-id',
                'album-id',
                'Deluxe',
                'deluxe',
                null,
                null,
                '["cassette"]',
            ],
        );

        await orm.migrator.up();

        const editionColumns = await connection.execute(
            'pragma table_info(editions)',
        );
        assert.deepEqual(columnNames(editionColumns), [
            'id',
            'album_id',
            'name',
            'normalized_name',
            'is_standard',
        ]);
        const copyColumns = await connection.execute(
            'pragma table_info(copies)',
        );
        assert.deepEqual(columnNames(copyColumns), [
            'id',
            'album_id',
            'edition_id',
            'release_id',
            'format',
            'date_added',
        ]);
        const wishColumns = await connection.execute(
            'pragma table_info(wishlist_selections)',
        );
        assert.deepEqual(columnNames(wishColumns), [
            'id',
            'album_id',
            'edition_id',
            'release_id',
            'formats',
            'date_added',
        ]);

        const albumColumns = await connection.execute(
            'pragma table_info(saved_albums)',
        );
        const namedEditionColumns = await connection.execute(
            'pragma table_info(named_editions)',
        );
        assert.equal(columnNames(albumColumns).includes('user_formats'), false);
        assert.equal(
            columnNames(namedEditionColumns).includes('user_formats'),
            false,
        );

        await connection.execute(
            'insert into editions (id, album_id, name, normalized_name, is_standard) values (?, ?, ?, ?, ?)',
            ['edition-id', 'album-id', 'Deluxe', 'deluxe', 0],
        );
        await connection.execute(
            'insert into editions (id, album_id, name, normalized_name, is_standard) values (?, ?, ?, ?, ?)',
            ['standard-edition-id', 'album-id', null, '', 1],
        );
        await assert.rejects(
            connection.execute(
                'insert into editions (id, album_id, name, normalized_name, is_standard) values (?, ?, ?, ?, ?)',
                ['duplicate-standard', 'album-id', null, '', 1],
            ),
            /unique constraint failed/iu,
        );
        await connection.execute(
            'insert into catalog_releases (id, album_id, title, status, date, country, formats, uncertain, edition_id, standard) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
            [
                'release-id',
                'album-id',
                'Deluxe CD + vinyl',
                'Official',
                '2001',
                'US',
                '["cd","vinyl"]',
                0,
                'edition-id',
                0,
            ],
        );
        await connection.execute(
            'insert into copies (id, album_id, edition_id, release_id, format) values (?, ?, ?, ?, ?)',
            ['copy-release', 'album-id', 'edition-id', 'release-id', null],
        );
        await connection.execute(
            'insert into copies (id, album_id, edition_id, release_id, format) values (?, ?, ?, ?, ?)',
            ['copy-unspecified-cd', 'album-id', 'edition-id', null, 'cd'],
        );
        await connection.execute(
            'insert into wishlist_selections (id, album_id, edition_id, release_id, formats) values (?, ?, ?, ?, ?)',
            ['wish-any-format', 'album-id', 'edition-id', null, '[]'],
        );
        await connection.execute(
            'insert into wishlist_selections (id, album_id, edition_id, release_id, formats) values (?, ?, ?, ?, ?)',
            ['wish-release', 'album-id', null, 'release-id', '[]'],
        );

        const release = await connection.execute(
            'select formats from catalog_releases where id = ?',
            ['release-id'],
        );
        const releaseCopy = await connection.execute(
            'select format, release_id from copies where id = ?',
            ['copy-release'],
        );
        const unspecifiedCopy = await connection.execute(
            'select format, release_id from copies where id = ?',
            ['copy-unspecified-cd'],
        );
        const wish = await connection.execute(
            'select formats from wishlist_selections where id = ?',
            ['wish-any-format'],
        );
        assert.deepEqual(release[0], { formats: '["cd","vinyl"]' });
        assert.deepEqual(releaseCopy[0], {
            format: null,
            release_id: 'release-id',
        });
        assert.deepEqual(unspecifiedCopy[0], {
            format: 'cd',
            release_id: null,
        });
        assert.deepEqual(wish[0], { formats: '[]' });
        const manager = orm.em.fork();
        const editionEntity = await manager
            .getRepository(EditionEntity)
            .findOneOrFail({ id: 'edition-id' });
        const releaseEntity = await manager
            .getRepository(CatalogReleaseEntity)
            .findOneOrFail({ id: 'release-id' });
        const copyEntity = await manager
            .getRepository(CopyEntity)
            .findOneOrFail({ id: 'copy-release' });
        const wishEntity = await manager
            .getRepository(WishlistSelectionEntity)
            .findOneOrFail({ id: 'wish-any-format' });
        assert.equal(editionEntity.name, 'Deluxe');
        assert.deepEqual(releaseEntity.formats, ['cd', 'vinyl']);
        assert.equal(copyEntity.format, null);
        assert.deepEqual(wishEntity.formats, []);

        await assert.rejects(
            connection.execute(
                'insert into copies (id, album_id, edition_id, release_id, format) values (?, ?, ?, ?, ?)',
                ['copy-invalid', 'album-id', 'edition-id', null, 'streaming'],
            ),
            /check constraint failed/iu,
        );
        await assert.rejects(
            connection.execute(
                'insert into copies (id, album_id, edition_id, release_id, format) values (?, ?, ?, ?, ?)',
                ['copy-no-format', 'album-id', 'edition-id', null, null],
            ),
            /check constraint failed/iu,
        );
        await assert.rejects(
            connection.execute('delete from catalog_releases where id = ?', [
                'release-id',
            ]),
            /foreign key constraint failed/iu,
        );

        await connection.execute(
            'insert into saved_albums (id, title, artist, credits) values (?, ?, ?, ?)',
            ['temporary-album', 'Temporary', 'Artist', '[]'],
        );
        await connection.execute(
            'insert into editions (id, album_id, name, normalized_name, is_standard) values (?, ?, ?, ?, ?)',
            ['temporary-edition', 'temporary-album', 'Bonus', 'bonus', 0],
        );
        await connection.execute(
            'insert into copies (id, album_id, edition_id, release_id, format) values (?, ?, ?, ?, ?)',
            [
                'temporary-copy',
                'temporary-album',
                'temporary-edition',
                null,
                'cd',
            ],
        );
        await connection.execute(
            'insert into wishlist_selections (id, album_id, edition_id, release_id, formats) values (?, ?, ?, ?, ?)',
            [
                'temporary-wish',
                'temporary-album',
                'temporary-edition',
                null,
                '[]',
            ],
        );
        await connection.execute('delete from saved_albums where id = ?', [
            'temporary-album',
        ]);
        assert.deepEqual(
            await connection.execute('select id from copies where id = ?', [
                'temporary-copy',
            ]),
            [],
        );
        assert.deepEqual(
            await connection.execute(
                'select id from wishlist_selections where id = ?',
                ['temporary-wish'],
            ),
            [],
        );
        await assert.rejects(
            connection.execute(
                'insert into copies (id, album_id, edition_id, release_id, format) values (?, ?, ?, ?, ?)',
                [
                    'copy-release-format',
                    'album-id',
                    'edition-id',
                    'release-id',
                    'cd',
                ],
            ),
            /check constraint failed/iu,
        );
    } finally {
        await orm.close();
        rmSync(directory, { recursive: true, force: true });
    }
});
