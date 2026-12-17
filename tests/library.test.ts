import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { MikroORM } from '@mikro-orm/sqlite';
import { GET as getLibrary } from '../src/app/api/library/route.ts';
import { GET, PUT } from '../src/app/api/library/[id]/route.ts';
import { createDatabaseConfig } from '../src/db/config.ts';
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

const id = '00000000-0000-0000-0000-000000000001';
const artistId = '00000000-0000-0000-0000-000000000002';
const secondId = '00000000-0000-0000-0000-000000000003';
const context = { params: Promise.resolve({ id }) };

function update(body: unknown, albumId = id) {
    return PUT(
        new Request(`http://localhost/api/library/${albumId}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
        }),
        { params: Promise.resolve({ id: albumId }) },
    );
}

test('Library persists, merges and edits formats offline and cleans up only after confirmation', async () => {
    const directory = mkdtempSync(join(tmpdir(), 'discfolio-library-'));
    const previousDirectory = process.env.DISCFOLIO_CONFIG_DIR;
    const previousCatalog = process.env.DISCFOLIO_MUSICBRAINZ_URL;
    let catalogRequests = 0;
    let include: string | null = null;
    const server = createServer((request, response) => {
        catalogRequests += 1;
        include = new URL(
            request.url ?? '/',
            'http://localhost',
        ).searchParams.get('inc');
        const albumId = request.url?.includes(secondId) ? secondId : id;
        response.setHeader('Content-Type', 'application/json');
        response.end(
            JSON.stringify({
                id: albumId,
                title: albumId === id ? 'Kid A' : 'Another album',
                'primary-type': 'Album',
                'first-release-date': '2000-10-02',
                'artist-credit': [
                    {
                        name: 'Radiohead',
                        joinphrase: ' & ',
                        artist: { id: artistId, name: 'Radiohead' },
                    },
                    { artist: { name: 'Guest' } },
                ],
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
        const existing = new DatabaseSync(join(directory, 'discfolio.sqlite'));
        existing.exec(
            "create table existing_data (value text); insert into existing_data values ('preserved')",
        );
        existing.close();
        const orm = await MikroORM.init({
            ...createDatabaseConfig(directory),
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
            assert.equal(
                (await orm.em.getConnection().execute('pragma foreign_keys'))[0]
                    ?.foreign_keys,
                1,
            );
            await orm.migrator.up();
        } finally {
            await orm.close();
        }

        assert.equal((await update({ mode: 'add', formats: [] })).status, 400);
        assert.equal(
            (await update({ mode: 'add', formats: ['streaming'] })).status,
            400,
        );
        assert.equal(
            (await update({ mode: 'add', formats: ['cd', 'cd'] })).status,
            400,
        );
        assert.equal(catalogRequests, 0);

        const added = await update({ mode: 'add', formats: ['vinyl', 'cd'] });
        assert.equal(added.status, 200);
        assert.deepEqual((await added.json()).credits, [
            { id: artistId, name: 'Radiohead', joinPhrase: ' & ' },
            { id: null, name: 'Guest', joinPhrase: '' },
        ]);
        assert.equal(catalogRequests, 1);
        assert.equal(include, 'artist-credits');
        assert.equal(
            (await update({ mode: 'add', formats: ['cd'] }, secondId)).status,
            200,
        );
        assert.deepEqual(
            (await (await getLibrary()).json()).map(
                (album: { title: string }) => album.title,
            ),
            ['Another album', 'Kid A'],
        );
        assert.equal(
            (
                await update(
                    { mode: 'replace', formats: [], confirmRemoval: true },
                    secondId,
                )
            ).status,
            200,
        );
        const constraintCheck = new DatabaseSync(
            join(directory, 'discfolio.sqlite'),
        );
        try {
            assert.throws(() =>
                constraintCheck.exec(
                    "update standard_editions set formats = '[]'",
                ),
            );
            constraintCheck.exec(
                "create trigger fail_update before update on standard_editions begin select raise(fail, 'storage failure'); end",
            );
        } finally {
            constraintCheck.close();
        }
        assert.equal(
            (await update({ mode: 'add', formats: ['digital'] })).status,
            500,
        );
        assert.deepEqual(
            (await (await GET(new Request('http://localhost'), context)).json())
                .formats,
            ['vinyl', 'cd'],
        );
        const recovery = new DatabaseSync(join(directory, 'discfolio.sqlite'));
        recovery.exec('drop trigger fail_update');
        recovery.close();
        await new Promise<void>((resolve, reject) =>
            server.close((error) => (error ? reject(error) : resolve())),
        );
        const merged = await update({
            mode: 'add',
            formats: ['cd', 'digital'],
        });
        assert.equal(merged.status, 200);
        assert.deepEqual((await merged.json()).formats, [
            'vinyl',
            'cd',
            'digital',
        ]);
        assert.equal((await getLibrary()).status, 200);
        const list = await (await getLibrary()).json();
        assert.equal(list.length, 1);
        assert.equal(list[0].title, 'Kid A');
        assert.deepEqual(
            (await (await GET(new Request('http://localhost'), context)).json())
                .credits[0].id,
            artistId,
        );

        const edit = await update({ mode: 'replace', formats: ['cassette'] });
        assert.deepEqual((await edit.json()).formats, ['cassette']);
        const refused = await update({ mode: 'replace', formats: [] });
        assert.equal(refused.status, 409);
        assert.deepEqual(
            (await (await GET(new Request('http://localhost'), context)).json())
                .formats,
            ['cassette'],
        );

        const removed = await update({
            mode: 'replace',
            formats: [],
            confirmRemoval: true,
        });
        assert.equal(removed.status, 200);
        assert.equal(await removed.json(), null);
        assert.equal(
            await (await GET(new Request('http://localhost'), context)).json(),
            null,
        );
        const database = new DatabaseSync(join(directory, 'discfolio.sqlite'));
        try {
            assert.equal(
                database
                    .prepare('select count(*) as count from saved_albums')
                    .get()?.count,
                0,
            );
            assert.equal(
                database
                    .prepare('select count(*) as count from standard_editions')
                    .get()?.count,
                0,
            );
            assert.equal(
                database.prepare('select value from existing_data').get()
                    ?.value,
                'preserved',
            );
            database.exec('pragma foreign_keys = on');
            assert.throws(() =>
                database.exec(
                    `insert into standard_editions values ('missing', '["cd"]')`,
                ),
            );
        } finally {
            database.close();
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

test('Library reports storage errors instead of claiming success', async (t) => {
    const directory = mkdtempSync(join(tmpdir(), 'discfolio-library-error-'));
    const previous = process.env.DISCFOLIO_CONFIG_DIR;
    const invalid = join(directory, 'file');
    const errorLog = t.mock.method(console, 'error', () => {});
    writeFileSync(invalid, '');
    process.env.DISCFOLIO_CONFIG_DIR = invalid;
    try {
        assert.equal(
            (await update({ mode: 'add', formats: ['cd'] })).status,
            500,
        );
        assert.equal((await getLibrary()).status, 500);
        const calls = errorLog.mock.calls;
        assert.equal(calls.length, 2);
        assert.equal(calls[0]?.arguments[0], 'Library request failed:');
        assert.equal(calls[1]?.arguments[0], 'Library loading failed:');
        for (const call of calls) {
            const error: unknown = call.arguments[1];
            assert.ok(error instanceof Error);
            assert.ok('code' in error);
            assert.equal(error.code, 'EEXIST');
        }
    } finally {
        if (previous === undefined) delete process.env.DISCFOLIO_CONFIG_DIR;
        else process.env.DISCFOLIO_CONFIG_DIR = previous;
        rmSync(directory, { recursive: true, force: true });
    }
});
