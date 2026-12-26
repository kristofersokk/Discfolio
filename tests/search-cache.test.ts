import './support/no-request-spacing.ts';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { test } from 'node:test';
import { MikroORM } from '@mikro-orm/sqlite';
import { GET as searchAlbums } from '@/app/api/albums/search/route';
import { GET as searchArtists } from '@/app/api/artists/search/route';
import { DELETE as clearSearchCache } from '@/app/api/search/cache/route';
import { createDatabaseConfig } from '@/db/config';

const artistId = '00000000-0000-4000-8000-000000000001';
const albumId = '00000000-0000-4000-8000-000000000002';
const editionId = '00000000-0000-4000-8000-000000000003';

test('Artist and Album search pages persist independently and refresh without losing stale results', async () => {
    const directory = mkdtempSync(
        join(process.cwd(), '.scratch', 'search-cache-'),
    );
    const previousDirectory = process.env.DISCFOLIO_CONFIG_DIR;
    const previousCatalog = process.env.DISCFOLIO_MUSICBRAINZ_URL;
    const originalNow = Date.now;
    let now = Date.now();
    let offline = false;
    let incomplete = false;
    let artistSearches = 0;
    let albumSearches = 0;
    let title = 'First album';
    const catalog = createServer((request, response) => {
        const url = new URL(request.url ?? '/', 'http://localhost');
        response.setHeader('Content-Type', 'application/json');
        if (offline) {
            response.writeHead(500).end('{}');
            return;
        }
        if (url.pathname === '/artist') {
            artistSearches += 1;
            response.end(
                JSON.stringify({
                    count: 1,
                    artists: [
                        {
                            id: artistId,
                            name: 'Radiohead',
                            country: 'GB',
                        },
                    ],
                }),
            );
            return;
        }
        if (url.pathname === '/release-group') {
            albumSearches += 1;
            response.end(
                JSON.stringify({
                    count: 1,
                    'release-groups': incomplete
                        ? []
                        : [
                              {
                                  id: albumId,
                                  title,
                                  'primary-type': 'Album',
                                  'artist-credit': [
                                      { artist: { name: 'Radiohead' } },
                                  ],
                              },
                          ],
                }),
            );
            return;
        }
        response.writeHead(404).end('{}');
    });
    catalog.listen(0, '127.0.0.1');
    await once(catalog, 'listening');
    const address = catalog.address();
    assert.ok(address && typeof address !== 'string');
    process.env.DISCFOLIO_CONFIG_DIR = directory;
    process.env.DISCFOLIO_MUSICBRAINZ_URL = `http://127.0.0.1:${address.port}/`;
    Date.now = () => now;

    try {
        const orm = await MikroORM.init(createDatabaseConfig(directory));
        try {
            await orm.migrator.up();
        } finally {
            await orm.close();
        }

        const artistRequest = () =>
            searchArtists(
                new Request('http://localhost/api/artists/search?q=radio'),
            );
        const albumRequest = (refresh = false) =>
            searchAlbums(
                new Request(
                    `http://localhost/api/albums/search?q=radio${refresh ? '&refresh=1' : ''}`,
                ),
            );
        const initialArtist = await artistRequest();
        const initialAlbum = await albumRequest();
        assert.equal(initialArtist.status, 200);
        assert.equal(initialAlbum.status, 200);
        assert.equal(artistSearches, 1);
        assert.equal(albumSearches, 1);

        const persistedArtist = await artistRequest();
        const persistedAlbum = await albumRequest();
        assert.equal((await persistedArtist.json()).cacheState, 'fresh');
        assert.equal((await persistedAlbum.json()).cacheState, 'fresh');
        assert.equal(artistSearches, 1);
        assert.equal(albumSearches, 1);

        const secondArtistPage = await searchArtists(
            new Request(
                'http://localhost/api/artists/search?q=radio&offset=25',
            ),
        );
        const secondAlbumPage = await searchAlbums(
            new Request('http://localhost/api/albums/search?q=radio&offset=25'),
        );
        assert.equal(secondArtistPage.status, 200);
        assert.equal(secondAlbumPage.status, 200);
        assert.equal(artistSearches, 2);
        assert.equal(albumSearches, 2);
        await searchArtists(
            new Request(
                'http://localhost/api/artists/search?q=radio&offset=25',
            ),
        );
        await searchAlbums(
            new Request('http://localhost/api/albums/search?q=radio&offset=25'),
        );
        assert.equal(artistSearches, 2);
        assert.equal(albumSearches, 2);

        now += 24 * 60 * 60 * 1000;
        const staleAlbum = await albumRequest();
        const stalePage = await staleAlbum.json();
        assert.equal(staleAlbum.status, 200);
        assert.equal(stalePage.cacheState, 'stale');
        assert.equal(stalePage.albums[0].title, 'First album');
        assert.equal(albumSearches, 2);

        title = 'Refreshed album';
        const refreshedAlbum = await albumRequest(true);
        assert.equal(refreshedAlbum.status, 200);
        assert.equal(
            (await refreshedAlbum.json()).albums[0].title,
            'Refreshed album',
        );
        assert.equal(albumSearches, 3);

        offline = true;
        now += 24 * 60 * 60 * 1000;
        const staleDuringFailure = await albumRequest();
        assert.equal(staleDuringFailure.status, 200);
        assert.equal((await staleDuringFailure.json()).cacheState, 'stale');
        const failedRefresh = await albumRequest(true);
        assert.equal(failedRefresh.status, 502);
        const retainedStale = await albumRequest();
        assert.equal(retainedStale.status, 200);
        assert.equal(
            (await retainedStale.json()).albums[0].title,
            'Refreshed album',
        );

        now += 29 * 24 * 60 * 60 * 1000;
        const expiredOffline = await albumRequest();
        assert.equal(expiredOffline.status, 502);
        offline = false;
        incomplete = true;
        const incompletePage = await albumRequest();
        assert.equal(incompletePage.status, 502);
        incomplete = false;
        assert.equal((await albumRequest()).status, 200);
        assert.equal(albumSearches, 5);

        const collection = await MikroORM.init(createDatabaseConfig(directory));
        try {
            await collection.em
                .getConnection()
                .execute(
                    "insert into saved_albums (id, title, artist, year, credits, catalog_formats, metadata_values, source_ids) values (?, ?, ?, null, '[]', '[]', '{}', '{}')",
                    [albumId, 'Saved album', 'Saved artist'],
                );
            await collection.em
                .getConnection()
                .execute(
                    "insert into editions (id, album_id, kind, name) values (?, ?, 'standard', 'Standard edition')",
                    [editionId, albumId],
                );
            await collection.em
                .getConnection()
                .execute(
                    "insert into copies (id, album_id, edition_id, release_id, format, date_added) values (?, ?, ?, null, 'cd', '2026-01-01')",
                    ['saved-copy', albumId, editionId],
                );
        } finally {
            await collection.close();
        }

        const cleared = await clearSearchCache();
        assert.equal(cleared.status, 200);
        assert.equal((await cleared.json()).cleared, true);
        const collectionAfterClear = await MikroORM.init(
            createDatabaseConfig(directory),
        );
        try {
            assert.equal(
                (
                    await collectionAfterClear.em
                        .getConnection()
                        .execute('select id from saved_albums where id = ?', [
                            albumId,
                        ])
                ).length,
                1,
            );
            assert.equal(
                (
                    await collectionAfterClear.em
                        .getConnection()
                        .execute('select id from copies where id = ?', [
                            'saved-copy',
                        ])
                ).length,
                1,
            );
        } finally {
            await collectionAfterClear.close();
        }
        const afterClear = await artistRequest();
        assert.equal(afterClear.status, 200);
        assert.equal(artistSearches, 3);
    } finally {
        Date.now = originalNow;
        if (previousDirectory === undefined)
            delete process.env.DISCFOLIO_CONFIG_DIR;
        else process.env.DISCFOLIO_CONFIG_DIR = previousDirectory;
        if (previousCatalog === undefined)
            delete process.env.DISCFOLIO_MUSICBRAINZ_URL;
        else process.env.DISCFOLIO_MUSICBRAINZ_URL = previousCatalog;
        catalog.close();
        await once(catalog, 'close');
        rmSync(directory, { recursive: true, force: true });
    }
});
