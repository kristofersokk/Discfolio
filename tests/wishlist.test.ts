import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { MikroORM } from '@mikro-orm/sqlite';
import { Migration001CreateLibrary } from '../migrations/001-create-library.ts';
import { Migration002CreateWishlist } from '../migrations/002-create-wishlist.ts';
import { Migration003CreateNamedEditions } from '../migrations/003-create-named-editions.ts';
import { Migration004AddFormatEvidence } from '../migrations/004-add-format-evidence.ts';
import { Migration005CatalogReleases } from '../migrations/005-catalog-releases.ts';
import { Migration006CacheArtwork } from '../migrations/006-cache-artwork.ts';
import { Migration007SaveAlbumEligibility } from '../migrations/007-save-album-eligibility.ts';
import { Migration008BindRefreshProgress } from '../migrations/008-bind-refresh-progress.ts';
import { Migration009CreateEditionCollectionModel } from '../migrations/009-create-edition-collection-model.ts';
import { Migration010ReleaseDiscoveryFreshness } from '../migrations/010-release-discovery-freshness.ts';
import { Migration011PersistArtworkIndependently } from '../migrations/011-persist-artwork-independently.ts';
import { Migration012PreserveMetadataProvenance } from '../migrations/012-preserve-metadata-provenance.ts';
import { Migration013CollectionEntryDates } from '../migrations/013-collection-entry-dates.ts';
import { PUT as updateLibrary } from '../src/app/api/library/[id]/route.ts';
import { GET as listWishlist } from '../src/app/api/wishlist/route.ts';
import {
    GET as getWish,
    PUT as updateWishlist,
} from '../src/app/api/wishlist/[id]/route.ts';
import { createDatabaseConfig } from '../src/db/config.ts';

const id = '00000000-0000-0000-0000-000000000001';
const secondId = '00000000-0000-0000-0000-000000000002';

function request(handler: typeof updateWishlist, body: unknown, albumId = id) {
    return handler(
        new Request(`http://localhost/${albumId}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
        }),
        { params: Promise.resolve({ id: albumId }) },
    );
}

test('Wishlist upgrades existing data and keeps membership and cleanup independent', async () => {
    const directory = mkdtempSync(join(tmpdir(), 'discfolio-wishlist-'));
    const previousDirectory = process.env.DISCFOLIO_CONFIG_DIR;
    const previousCatalog = process.env.DISCFOLIO_MUSICBRAINZ_URL;
    let requests = 0;
    const server = createServer((req, res) => {
        requests += 1;
        const albumId = req.url?.includes(secondId) ? secondId : id;
        res.setHeader('Content-Type', 'application/json');
        res.end(
            JSON.stringify({
                id: albumId,
                title: albumId === id ? 'Zulu' : 'Alpha',
                'primary-type': 'Album',
                'artist-credit': [{ artist: { name: 'Artist' } }],
            }),
        );
    });
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const address = server.address();
    assert.ok(address && typeof address !== 'string');
    process.env.DISCFOLIO_CONFIG_DIR = directory;
    process.env.DISCFOLIO_MUSICBRAINZ_URL = `http://127.0.0.1:${address.port}/`;
    try {
        const config = createDatabaseConfig(directory);
        const orm = await MikroORM.init({
            ...config,
            migrations: {
                snapshot: false,
                migrationsList: [
                    {
                        name: '001-create-library',
                        class: Migration001CreateLibrary,
                    },
                    {
                        name: '002-create-wishlist',
                        class: Migration002CreateWishlist,
                    },
                    {
                        name: '003-create-named-editions',
                        class: Migration003CreateNamedEditions,
                    },
                    {
                        name: '004-add-format-evidence',
                        class: Migration004AddFormatEvidence,
                    },
                    {
                        name: '005-catalog-releases',
                        class: Migration005CatalogReleases,
                    },
                    {
                        name: '006-cache-artwork',
                        class: Migration006CacheArtwork,
                    },
                    {
                        name: '007-save-album-eligibility',
                        class: Migration007SaveAlbumEligibility,
                    },
                    {
                        name: '008-bind-refresh-progress',
                        class: Migration008BindRefreshProgress,
                    },
                    {
                        name: '009-create-edition-collection-model',
                        class: Migration009CreateEditionCollectionModel,
                    },
                    {
                        name: '010-release-discovery-freshness',
                        class: Migration010ReleaseDiscoveryFreshness,
                    },
                    {
                        name: '011-persist-artwork-independently',
                        class: Migration011PersistArtworkIndependently,
                    },
                    {
                        name: '012-preserve-metadata-provenance',
                        class: Migration012PreserveMetadataProvenance,
                    },
                    {
                        name: '013-collection-entry-dates',
                        class: Migration013CollectionEntryDates,
                    },
                ],
            },
        });
        try {
            await orm.migrator.up({ to: '001-create-library' });
            await orm.em
                .getConnection()
                .execute(
                    'insert into saved_albums (id, title, artist, credits) values (?, ?, ?, ?)',
                    [id, 'Zulu', 'Artist', '[]'],
                );
            await orm.em
                .getConnection()
                .execute(
                    'insert into standard_editions (album_id, formats) values (?, ?)',
                    [id, '["cd"]'],
                );
            await orm.migrator.up();
        } finally {
            await orm.close();
        }
        assert.equal(
            (
                await request(updateWishlist, {
                    action: 'save',
                    formats: ['cd', 'cd'],
                })
            ).status,
            400,
        );
        assert.equal(
            (
                await request(updateWishlist, {
                    action: 'save',
                    formats: ['streaming'],
                })
            ).status,
            400,
        );
        assert.equal(
            (
                await request(updateWishlist, {
                    action: 'save',
                    formats: ['cd', 'vinyl'],
                })
            ).status,
            200,
        );
        assert.equal(requests, 0);
        assert.equal(
            (
                await request(
                    updateWishlist,
                    { action: 'save', formats: [] },
                    secondId,
                )
            ).status,
            200,
        );
        assert.deepEqual(
            (await (await listWishlist()).json()).map(
                (album: { title: string }) => album.title,
            ),
            ['Alpha', 'Zulu'],
        );
        await new Promise<void>((resolve, reject) =>
            server.close((error) => (error ? reject(error) : resolve())),
        );

        const failing = new DatabaseSync(join(directory, 'discfolio.sqlite'));
        failing.exec(
            "create trigger fail_wish_update before update on wishlist_entries begin select raise(fail, 'storage failure'); end",
        );
        failing.close();
        assert.equal(
            (await request(updateWishlist, { action: 'save', formats: [] }))
                .status,
            500,
        );
        assert.deepEqual(
            (
                await (
                    await getWish(new Request('http://localhost'), {
                        params: Promise.resolve({ id }),
                    })
                ).json()
            ).formats,
            ['cd', 'vinyl'],
        );
        const recovery = new DatabaseSync(join(directory, 'discfolio.sqlite'));
        recovery.exec('drop trigger fail_wish_update');
        recovery.close();
        assert.equal(
            (await request(updateWishlist, { action: 'save', formats: [] }))
                .status,
            200,
        );
        assert.deepEqual(
            (
                await (
                    await getWish(new Request('http://localhost'), {
                        params: Promise.resolve({ id }),
                    })
                ).json()
            ).formats,
            [],
        );
        assert.equal(
            (await request(updateLibrary, { mode: 'add', formats: ['vinyl'] }))
                .status,
            200,
        );
        assert.deepEqual(
            (
                await (
                    await getWish(new Request('http://localhost'), {
                        params: Promise.resolve({ id }),
                    })
                ).json()
            ).formats,
            [],
        );
        assert.equal(
            (await request(updateLibrary, { mode: 'replace', formats: [] }))
                .status,
            200,
        );
        assert.equal(
            (await request(updateLibrary, { mode: 'add', formats: ['cd'] }))
                .status,
            200,
        );
        assert.equal(
            (await request(updateWishlist, { action: 'remove' })).status,
            200,
        );
        assert.equal(
            (await request(updateWishlist, { action: 'save', formats: ['cd'] }))
                .status,
            200,
        );
        assert.equal(
            (await request(updateLibrary, { mode: 'replace', formats: [] }))
                .status,
            200,
        );
        assert.equal(
            (await request(updateWishlist, { action: 'remove' })).status,
            409,
        );

        const database = new DatabaseSync(join(directory, 'discfolio.sqlite'));
        try {
            database.exec('pragma foreign_keys = on');
            assert.throws(() =>
                database.exec(
                    `insert into wishlist_entries values ('missing', '[]')`,
                ),
            );
            assert.throws(() =>
                database.exec(
                    `update wishlist_entries set formats = '{}' where album_id = '${id}'`,
                ),
            );
            assert.equal(
                database
                    .prepare(
                        'select count(*) as count from wishlist_entries where album_id = ?',
                    )
                    .get(id)?.count,
                1,
            );
            assert.equal(
                database
                    .prepare(
                        'select count(*) as count from saved_albums where id = ?',
                    )
                    .get(id)?.count,
                1,
            );
        } finally {
            database.close();
        }
        assert.equal(
            (
                await request(updateWishlist, {
                    action: 'remove',
                    confirmRemoval: true,
                })
            ).status,
            200,
        );
        const after = new DatabaseSync(join(directory, 'discfolio.sqlite'));
        try {
            assert.equal(
                after
                    .prepare(
                        'select count(*) as count from saved_albums where id = ?',
                    )
                    .get(id)?.count,
                0,
            );
            assert.equal(
                after
                    .prepare(
                        'select count(*) as count from wishlist_entries where album_id = ?',
                    )
                    .get(id)?.count,
                0,
            );
        } finally {
            after.close();
        }
    } finally {
        if (server.listening)
            await new Promise<void>((resolve) => server.close(() => resolve()));
        if (previousDirectory === undefined)
            delete process.env.DISCFOLIO_CONFIG_DIR;
        else process.env.DISCFOLIO_CONFIG_DIR = previousDirectory;
        if (previousCatalog === undefined)
            delete process.env.DISCFOLIO_MUSICBRAINZ_URL;
        else process.env.DISCFOLIO_MUSICBRAINZ_URL = previousCatalog;
        rmSync(directory, { recursive: true, force: true });
    }
});
