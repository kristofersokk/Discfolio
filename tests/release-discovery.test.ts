import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { test } from 'node:test';
import { MikroORM } from '@mikro-orm/sqlite';
import { GET, PUT } from '../src/app/api/albums/[id]/releases/route.ts';
import { createDatabaseConfig } from '../src/db/config.ts';
import {
    changeLibrary,
    findSavedAlbum,
    findWishedAlbum,
} from '../src/library/store.ts';

test('discovering Releases for an unsaved Album caches results without collection membership', async () => {
    const directory = mkdtempSync(
        join(process.cwd(), '.scratch', 'discovery-'),
    );
    const previousDirectory = process.env.DISCFOLIO_CONFIG_DIR;
    const previousCatalog = process.env.DISCFOLIO_MUSICBRAINZ_URL;
    const id = '00000000-0000-4000-8000-000000000001';
    const releaseId = '00000000-0000-4000-8000-000000000002';
    const context = { params: Promise.resolve({ id }) };
    let offline = false;
    const catalog = createServer((request, response) => {
        if (offline) {
            response.writeHead(503).end();
            return;
        }
        response.setHeader('Content-Type', 'application/json');
        response.end(
            JSON.stringify(
                request.url?.startsWith('/release-group/')
                    ? {
                          id,
                          title: 'Album',
                          'primary-type': 'Album',
                          'artist-credit': [{ artist: { name: 'Artist' } }],
                      }
                    : {
                          count: 1,
                          releases: [
                              {
                                  id: releaseId,
                                  title: 'Album',
                                  status: 'Official',
                                  media: [{ format: 'CD' }],
                              },
                          ],
                      },
            ),
        );
    });
    catalog.listen(0, '127.0.0.1');
    await once(catalog, 'listening');
    const address = catalog.address();
    assert.ok(address && typeof address !== 'string');
    process.env.DISCFOLIO_CONFIG_DIR = directory;
    process.env.DISCFOLIO_MUSICBRAINZ_URL = `http://127.0.0.1:${address.port}/`;
    try {
        const config = createDatabaseConfig(directory);
        const orm = await MikroORM.init({
            ...config,
            migrations: { ...config.migrations, snapshot: false },
        });
        try {
            await orm.migrator.up();
        } finally {
            await orm.close();
        }
        const url = `http://localhost/api/albums/${id}/releases`;
        const discovered = await PUT(
            new Request(url, { method: 'PUT' }),
            context,
        );
        assert.equal(discovered.status, 200, await discovered.clone().text());
        assert.equal((await discovered.json()).releases[0].id, releaseId);
        const cached = await GET(new Request(url), context);
        assert.equal((await cached.json()).releases[0].id, releaseId);
        assert.equal(await findSavedAlbum(id), null);
        assert.equal(await findWishedAlbum(id), null);
        offline = true;
        const saved = await changeLibrary(id, { mode: 'add', formats: ['cd'] });
        assert.deepEqual(saved?.formats, ['cd']);
        assert.equal(await findWishedAlbum(id), null);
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
