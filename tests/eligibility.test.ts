import './support/no-request-spacing.ts';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { MikroORM } from '@mikro-orm/sqlite';
import { createDatabaseConfig } from '@/db/config';
import { Migration001CreateSchema } from '@migrations/001-create-schema';

const artist = '00000000-0000-4000-8000-000000000090';
const album = '00000000-0000-4000-8000-000000000002';

test('saved albums retain only confirmed eligibility evidence', async () => {
    const directory = mkdtempSync(join(tmpdir(), 'discfolio-eligibility-'));
    const oldDirectory = process.env.DISCFOLIO_CONFIG_DIR;
    const oldCatalog = process.env.DISCFOLIO_MUSICBRAINZ_URL;
    const oldArtwork = process.env.DISCFOLIO_ARTWORK_URL;
    let status: string | null = 'Pseudo-Release';
    let incomplete = false;
    let failLaterPage = true;
    const server = createServer((request, response) => {
        const url = new URL(request.url ?? '/', 'http://localhost');
        response.setHeader('Content-Type', 'application/json');
        if (url.pathname === `/release-group/${album}`) {
            response.end(
                JSON.stringify({
                    id: album,
                    title: 'Saved album',
                    'primary-type': 'Album',
                    'artist-credit': [
                        { artist: { id: artist, name: 'Artist' } },
                    ],
                }),
            );
        } else if (url.pathname === '/release-group') {
            response.end(
                JSON.stringify({
                    'release-group-count': 1,
                    'release-groups': [
                        {
                            id: album,
                            title: 'Saved album',
                            'primary-type': 'Album',
                            'artist-credit': [
                                { artist: { id: artist, name: 'Artist' } },
                            ],
                        },
                    ],
                }),
            );
        } else if (url.searchParams.get('inc')?.includes('recordings')) {
            // Release discovery, which browses with recordings.
            response.end(
                JSON.stringify({
                    'release-count': 1,
                    releases: [
                        {
                            id: '00000000-0000-4000-8000-000000000003',
                            title: 'Saved album',
                            status: 'Official',
                            media: [{ format: 'CD', tracks: [] }],
                            'label-info': [],
                            'artist-credit': [],
                            'release-group': {},
                        },
                    ],
                }),
            );
        } else if (
            incomplete &&
            failLaterPage &&
            url.searchParams.get('offset') === '1'
        ) {
            response.writeHead(500).end('{}');
        } else {
            response.end(
                JSON.stringify({
                    'release-count': incomplete ? 2 : 1,
                    releases: [
                        url.searchParams.has('artist')
                            ? { status, 'release-group': { id: album } }
                            : { status },
                    ],
                }),
            );
        }
    });
    try {
        server.listen(0, '127.0.0.1');
        await once(server, 'listening');
        const address = server.address();
        assert.ok(address && typeof address !== 'string');
        process.env.DISCFOLIO_CONFIG_DIR = directory;
        process.env.DISCFOLIO_MUSICBRAINZ_URL = `http://127.0.0.1:${address.port}/`;
        process.env.DISCFOLIO_ARTWORK_URL = `http://127.0.0.1:${address.port}/`;
        const orm = await MikroORM.init({
            ...createDatabaseConfig(directory),
            migrations: {
                snapshot: false,
                migrationsList: [
                    {
                        name: '001-create-schema',
                        class: Migration001CreateSchema,
                    },
                ],
            },
        });
        try {
            await orm.migrator.up();
            await orm.em
                .getConnection()
                .execute(
                    'insert into saved_albums (id, title, artist, credits) values (?, ?, ?, ?)',
                    [
                        album,
                        'Saved album',
                        'Artist',
                        JSON.stringify([
                            { id: artist, name: 'Artist', joinPhrase: '' },
                        ]),
                    ],
                );
            await orm.em
                .getConnection()
                .execute(
                    "insert into editions (id, album_id, kind, name) values ('00000000-0000-4000-8000-0000000000e0', ?, 'unknown', 'Unknown edition')",
                    [album],
                );
            await orm.em
                .getConnection()
                .execute(
                    "insert into wishlist_selections (id, album_id, edition_id, formats) values ('00000000-0000-4000-8000-0000000000e1', ?, '00000000-0000-4000-8000-0000000000e0', '[]')",
                    [album],
                );
        } finally {
            await orm.close();
        }
        const { GET: browse } =
            await import('@/app/api/artists/[id]/albums/route');
        const { GET: evidence } =
            await import('@/app/api/artists/[id]/eligibility/route');
        const { listSelectedAlbums } = await import('@/library/selections');
        const context = { params: Promise.resolve({ id: artist }) };
        const check = async () =>
            (
                await (
                    await evidence(new Request('http://localhost/'), context)
                ).json()
            ).ineligibleIds;
        const discover = () =>
            browse(new Request('http://localhost/?offset=0'), context);
        assert.equal(
            (await listSelectedAlbums('wishlist'))[0]?.title,
            'Saved album',
        );
        assert.deepEqual(await check(), []);
        assert.equal((await discover()).status, 200);
        assert.deepEqual(await check(), [album]);
        status = null;
        assert.equal((await discover()).status, 200);
        assert.deepEqual(await check(), [album]);
        const { refreshSavedAlbum } = await import('@/library/refresh');
        let batch = await refreshSavedAlbum(album);
        while (batch.next && batch.next.phase !== 'eligibility')
            batch = await refreshSavedAlbum(album, batch.next);
        assert.ok(batch.next);
        // A retry does not make MusicBrainz know the status.
        batch = await refreshSavedAlbum(album, {
            ...batch.next,
            incomplete: false,
            retryable: false,
        });
        assert.equal(batch.incomplete, true);
        assert.equal(batch.retryable, false);
        while (batch.next) batch = await refreshSavedAlbum(album, batch.next);
        assert.deepEqual(await check(), [album]);
        status = 'Official';
        const database = new DatabaseSync(join(directory, 'discfolio.sqlite'));
        database.exec(
            'alter table saved_album_eligibility rename to unavailable_eligibility',
        );
        const withoutPersistence = await discover();
        assert.equal(withoutPersistence.status, 200);
        assert.equal((await withoutPersistence.json()).eligibilityError, true);
        database.exec(
            'alter table unavailable_eligibility rename to saved_album_eligibility',
        );
        database.close();
        assert.equal((await discover()).status, 200);
        assert.deepEqual(await check(), []);
        status = 'Pseudo-Release';
        incomplete = true;
        assert.equal((await discover()).status, 502);
        assert.deepEqual(await check(), []);
        batch = await refreshSavedAlbum(album);
        while (batch.next?.phase !== 'eligibility')
            batch = await refreshSavedAlbum(album, batch.next!);
        assert.ok(batch.next);
        batch = await refreshSavedAlbum(album, batch.next);
        assert.ok(batch.next);
        await assert.rejects(refreshSavedAlbum(album, batch.next), /HTTP 500/u);
        assert.deepEqual(await check(), []);
        failLaterPage = false;
        while (batch.next) batch = await refreshSavedAlbum(album, batch.next);
        assert.deepEqual(await check(), [album]);
    } finally {
        if (oldDirectory === undefined) delete process.env.DISCFOLIO_CONFIG_DIR;
        else process.env.DISCFOLIO_CONFIG_DIR = oldDirectory;
        if (oldCatalog === undefined)
            delete process.env.DISCFOLIO_MUSICBRAINZ_URL;
        else process.env.DISCFOLIO_MUSICBRAINZ_URL = oldCatalog;
        if (oldArtwork === undefined) delete process.env.DISCFOLIO_ARTWORK_URL;
        else process.env.DISCFOLIO_ARTWORK_URL = oldArtwork;
        await new Promise<void>((resolve, reject) =>
            server.close((error) => (error ? reject(error) : resolve())),
        );
        rmSync(directory, { recursive: true, force: true });
    }
});
