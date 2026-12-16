import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { existsSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { MikroORM } from '@mikro-orm/sqlite';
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

const id = '00000000-0000-0000-0000-000000000001';
const directory = await mkdtemp(join(tmpdir(), 'discfolio-standalone-live-'));
const pixel = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/l3sAAAAASUVORK5CYII=',
    'base64',
);
const catalog = createServer((request, response) => {
    if (request.url?.includes('front-250')) {
        response.writeHead(200, { 'Content-Type': 'image/png' }).end(pixel);
        return;
    }
    response.setHeader('Content-Type', 'application/json');
    response.end(
        JSON.stringify({
            id,
            title: 'Standalone album',
            'primary-type': 'Album',
            'artist-credit': [{ artist: { name: 'Artist' } }],
        }),
    );
});
let child;
let logs = '';

async function listen(server) {
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const address = server.address();
    assert.ok(address && typeof address !== 'string');
    return address.port;
}

async function close(server) {
    await new Promise((resolveClose, reject) =>
        server.close((error) => (error ? reject(error) : resolveClose())),
    );
}

async function stop() {
    if (child && child.exitCode === null) {
        const exited = once(child, 'exit');
        child.kill();
        await exited;
    }
}

try {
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
            ],
        },
    });
    try {
        await orm.migrator.up();
    } finally {
        await orm.close();
    }
    const catalogPort = await listen(catalog);
    const probe = createServer();
    const port = await listen(probe);
    await close(probe);
    const base = `http://127.0.0.1:${port}`;
    const standalone = resolve('.next', 'standalone');
    for (const suffix of ['', '-wal', '-shm', '-journal']) {
        assert.equal(
            existsSync(join(standalone, '.data', `discfolio.sqlite${suffix}`)),
            false,
            'Standalone output must not include a local collection database.',
        );
    }
    async function start() {
        child = spawn(process.execPath, ['server.js'], {
            cwd: standalone,
            env: {
                ...process.env,
                PORT: String(port),
                HOSTNAME: '127.0.0.1',
                DISCFOLIO_CONFIG_DIR: directory,
                DISCFOLIO_MUSICBRAINZ_URL: `http://127.0.0.1:${catalogPort}/`,
                DISCFOLIO_ARTWORK_URL: `http://127.0.0.1:${catalogPort}/`,
            },
            stdio: ['ignore', 'pipe', 'pipe'],
        });
        child.stdout.on('data', (chunk) => {
            logs += chunk;
        });
        child.stderr.on('data', (chunk) => {
            logs += chunk;
        });
        const deadline = Date.now() + 30_000;
        while (Date.now() < deadline) {
            if (child.exitCode !== null)
                throw new Error(`Standalone exited:\n${logs}`);
            try {
                if ((await fetch(`${base}/api/health`)).ok) return;
            } catch {
                // The server may still be starting.
            }
            await new Promise((resolveWait) => setTimeout(resolveWait, 200));
        }
        throw new Error(`Standalone failed to start:\n${logs}`);
    }
    const update = (formats, mode = 'add') =>
        fetch(`${base}/api/library/${id}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ mode, formats }),
        });

    await start();
    let response = await fetch(`${base}/api/albums/${id}/artwork`, {
        cache: 'no-store',
    });
    assert.equal(response.status, 200);
    assert.equal(
        response.headers.get('Cache-Control'),
        'public, max-age=604800, immutable',
    );
    assert.deepEqual(Buffer.from(await response.arrayBuffer()), pixel);
    response = await fetch(`${base}/api/library`);
    assert.deepEqual(await response.json(), []);
    response = await update(['vinyl', 'cd']);
    assert.equal(response.status, 200, await response.text());
    response = await fetch(`${base}/api/wishlist/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'save', formats: [] }),
    });
    assert.equal(response.status, 200, await response.text());
    response = await fetch(`${base}/api/albums/${id}/editions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            action: 'create',
            name: 'Deluxe',
            list: 'wishlist',
            formats: [],
        }),
    });
    assert.equal(response.status, 200);
    const edition = await response.json();
    await stop();
    await close(catalog);
    await start();
    response = await fetch(`${base}/api/albums/${id}/artwork`, {
        cache: 'no-store',
    });
    assert.equal(response.status, 200);
    assert.deepEqual(Buffer.from(await response.arrayBuffer()), pixel);
    response = await fetch(`${base}/api/albums/${id}/releases`);
    assert.equal(response.status, 200);
    assert.equal((await response.json()).fresh, false);
    response = await fetch(`${base}/api/albums/${id}/editions`);
    assert.equal('userFormats' in (await response.json()), false);
    response = await fetch(`${base}/api/library`);
    assert.equal(response.status, 200);
    const albums = await response.json();
    assert.equal(albums[0].title, 'Standalone album');
    assert.deepEqual(albums[0].formats, ['vinyl', 'cd']);
    response = await update(['digital'], 'replace');
    assert.equal(response.status, 200, await response.text());
    response = await fetch(`${base}/api/albums/${id}/editions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            action: 'rename',
            id: edition.id,
            name: 'Remastered',
        }),
    });
    assert.equal(response.status, 200);
    assert.equal((await response.json()).name, 'Remastered');
    response = await fetch(`${base}/api/wishlist`);
    assert.deepEqual((await response.json())[0].formats, []);
    response = await fetch(`${base}/api/wishlist/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'save', formats: ['cd'] }),
    });
    assert.equal(response.status, 200, await response.text());
    console.log(
        'Standalone Library, Wishlist, and named-edition persistence and offline editing passed.',
    );
} finally {
    await stop();
    if (catalog.listening) await close(catalog);
    await rm(directory, { recursive: true, force: true });
}
