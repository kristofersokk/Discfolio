import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { test } from 'node:test';
import { MikroORM } from '@mikro-orm/sqlite';
import { createDatabaseConfig } from '@/db/config';
import {
    CatalogReleaseEntity,
    CopyEntity,
    EditionEntity,
    WishlistSelectionEntity,
} from '@/db/entities';
import { listCatalogReleases } from '@/library/editions';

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
        const albumId = '00000000-0000-4000-8000-000000000001';
        const editionId = '00000000-0000-4000-8000-000000000002';
        const releaseId = '00000000-0000-4000-8000-000000000003';
        const catalog = createServer((_request, response) => {
            response.setHeader('Content-Type', 'application/json');
            response.end(
                JSON.stringify({
                    'release-count': 1,
                    releases: [
                        {
                            id: releaseId,
                            title: 'Updated issuing',
                            status: 'Official',
                            date: '2002',
                            country: 'US',
                            media: [{ format: 'Vinyl', tracks: [] }],
                            'label-info': [],
                            'artist-credit': [],
                            'release-group': {},
                        },
                    ],
                }),
            );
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
                    "insert into editions (id, album_id, kind, name) values (?, ?, 'standard', 'Standard edition')",
                    [editionId, albumId],
                );
                await connection.execute(
                    'insert into catalog_releases (id, album_id, title, status, date, country, formats, uncertain, edition_id) values (?, ?, ?, ?, ?, ?, ?, ?, ?)',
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
                    ],
                );
                await connection.execute(
                    'insert into copies (id, album_id, edition_id, release_id, format) values (?, ?, ?, ?, ?)',
                    ['copy-id', albumId, editionId, releaseId, null],
                );
                await connection.execute(
                    'insert into wishlist_selections (id, album_id, edition_id, release_id, formats) values (?, ?, ?, ?, ?)',
                    ['wish-id', albumId, editionId, releaseId, '[]'],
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
        await orm.migrator.up();
        const connection = orm.em.getConnection();
        await connection.execute(
            'insert into saved_albums (id, title, artist, credits) values (?, ?, ?, ?)',
            ['album-id', 'Album', 'Artist', '[]'],
        );

        const editionColumns = await connection.execute(
            'pragma table_info(editions)',
        );
        assert.deepEqual(columnNames(editionColumns), [
            'id',
            'album_id',
            'kind',
            'name',
            'track_count',
            'corrected_name',
        ]);
        const moveColumns = await connection.execute(
            'pragma table_info(release_moves)',
        );
        assert.deepEqual(columnNames(moveColumns), [
            'release_id',
            'edition_id',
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

        await connection.execute(
            "insert into editions (id, album_id, kind, name) values (?, ?, 'standard', 'Standard edition')",
            ['edition-id', 'album-id'],
        );
        await connection.execute(
            "insert into editions (id, album_id, kind, name) values (?, ?, 'unknown', 'Unknown edition')",
            ['unknown-edition-id', 'album-id'],
        );
        await connection.execute(
            "insert into editions (id, album_id, kind, name, track_count) values (?, ?, 'named', 'Deluxe edition', 18), (?, ?, 'expanded', 'Expanded edition (+1 track)', 18)",
            [
                'deluxe-edition-id',
                'album-id',
                'expanded-edition-id',
                'album-id',
            ],
        );
        await connection.execute(
            "insert into editions (id, album_id, kind, name) values (?, ?, 'collector', 'Bandcamp download')",
            ['collector-edition-id', 'album-id'],
        );
        await assert.rejects(
            connection.execute(
                "insert into editions (id, album_id, kind, name) values (?, ?, 'deluxe', 'Deluxe edition')",
                ['invalid-kind', 'album-id'],
            ),
            /check constraint failed/iu,
        );
        await connection.execute(
            'insert into catalog_releases (id, album_id, title, status, date, country, formats, uncertain, edition_id) values (?, ?, ?, ?, ?, ?, ?, ?, ?)',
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
            ['wish-release', 'album-id', 'edition-id', 'release-id', '[]'],
        );
        await assert.rejects(
            connection.execute(
                'insert into wishlist_selections (id, album_id, edition_id, release_id, formats) values (?, ?, ?, ?, ?)',
                ['wish-no-edition', 'album-id', null, 'release-id', '[]'],
            ),
            /CHECK constraint failed: wishlist_selections_release_with_edition_check/u,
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
        assert.equal(editionEntity.kind, 'standard');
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
            "insert into editions (id, album_id, kind, name) values (?, ?, 'unknown', 'Unknown edition')",
            ['temporary-edition', 'temporary-album'],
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
        await connection.execute(
            'insert into release_discovery (album_id) values (?)',
            ['temporary-album'],
        );
        await connection.execute('delete from saved_albums where id = ?', [
            'temporary-album',
        ]);
        assert.deepEqual(
            await connection.execute(
                'select album_id from release_discovery where album_id = ?',
                ['temporary-album'],
            ),
            [],
        );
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
