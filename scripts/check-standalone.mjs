import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import {
    cpSync,
    existsSync,
    readdirSync,
    readFileSync,
    realpathSync,
} from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { basename, join, resolve, sep } from 'node:path';
const id = '00000000-0000-4000-8000-000000000001';
const directory = await mkdtemp(join(tmpdir(), 'discfolio-standalone-live-'));
const config = join(directory, 'config');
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
    const catalogPort = await listen(catalog);
    const probe = createServer();
    const port = await listen(probe);
    await close(probe);
    const base = `http://127.0.0.1:${port}`;
    const output = resolve('.next', 'standalone');
    for (const folder of ['docs', 'tests']) {
        assert.equal(
            existsSync(join(output, folder)),
            false,
            `Standalone output must not include ${folder}/: something makes the build trace the whole project.`,
        );
    }
    for (const suffix of ['', '-wal', '-shm', '-journal']) {
        assert.equal(
            existsSync(join(output, '.data', `discfolio.sqlite${suffix}`)),
            false,
            'Standalone output must not include a local collection database.',
        );
    }
    const license = 'src/app/fonts/OFL.txt';
    assert.ok(
        existsSync(join(output, license)),
        'Standalone output must include the license text of the font files.',
    );
    assert.deepEqual(
        readFileSync(join(output, license)),
        readFileSync(license),
    );
    // The app runs from a copy outside the repository, laid out as the
    // Dockerfile does it, so that nothing the output lacks is found here.
    const app = join(directory, 'app');
    cpSync(output, app, {
        recursive: true,
        dereference: true,
        // The build copies .env files into the output.
        filter: (source) => !basename(source).startsWith('.env'),
    });
    for (const path of ['migrations', 'src/db', 'scripts/start-standalone.mjs'])
        cpSync(path, join(app, path), { recursive: true });
    // A link out of the copy would find packages in the repository.
    for (const entry of readdirSync(app, {
        recursive: true,
        withFileTypes: true,
    })) {
        if (!entry.isSymbolicLink()) continue;
        const link = join(entry.parentPath, entry.name);
        assert.ok(
            realpathSync(link).startsWith(realpathSync(app) + sep),
            `${link} leads out of the copy.`,
        );
    }
    async function start(configDirectory) {
        const env = {
            ...process.env,
            PORT: String(port),
            HOSTNAME: '127.0.0.1',
            DISCFOLIO_MUSICBRAINZ_URL: `http://127.0.0.1:${catalogPort}/`,
            DISCFOLIO_ARTWORK_URL: `http://127.0.0.1:${catalogPort}/`,
        };
        delete env.NODE_PATH;
        delete env.DISCFOLIO_CONFIG_DIR;
        if (configDirectory) env.DISCFOLIO_CONFIG_DIR = configDirectory;
        child = spawn(process.execPath, ['scripts/start-standalone.mjs'], {
            windowsHide: true,
            cwd: app,
            env,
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
    const album = {
        id,
        title: 'Standalone album',
        artist: 'Standalone artist',
        year: null,
        credits: [],
    };
    const send = (path, body) =>
        fetch(`${base}/api/albums/${id}/${path}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
        });
    // Both save the Album's Unknown edition, as it has no Releases.
    const readSelections = async () =>
        (await fetch(`${base}/api/albums/${id}/selections`)).json();
    const saveLibrary = async (formats) => {
        const { editions, entries } = await readSelections();
        return send('selections', {
            list: 'library',
            madeFrom: {
                editions: editions.map((edition) => ({
                    id: edition.id,
                    kind: edition.kind,
                })),
                entryIds: entries.map((entry) => entry.id),
            },
            album,
            selections: [{ editionId: null, formats }],
            confirmedCopyIds: editions.flatMap((edition) =>
                edition.copies.map((copy) => copy.id),
            ),
        });
    };
    const saveWish = async (formats) => {
        const unknown = (await readSelections()).editions.find(
            (edition) => edition.kind === 'unknown',
        );
        return send('wish', {
            target: {
                type: 'edition',
                editionId: unknown?.id ?? null,
                kind: 'unknown',
            },
            formats,
            album,
        });
    };

    await start(config);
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
    response = await saveLibrary(['vinyl', 'cd']);
    assert.equal(response.status, 200, await response.text());
    response = await saveWish([]);
    assert.equal(response.status, 200, await response.text());
    await stop();
    await close(catalog);
    await start(config);
    response = await fetch(`${base}/api/albums/${id}/artwork`, {
        cache: 'no-store',
    });
    assert.equal(response.status, 200);
    assert.deepEqual(Buffer.from(await response.arrayBuffer()), pixel);
    response = await fetch(`${base}/api/albums/${id}/releases`);
    assert.equal(response.status, 200);
    assert.equal((await response.json()).fresh, false);
    response = await fetch(`${base}/api/albums/${id}/editions`);
    assert.equal(response.status, 200);
    assert.deepEqual(
        (await response.json()).editions.map((edition) => edition.kind),
        ['unknown'],
    );
    response = await fetch(`${base}/api/library`);
    assert.equal(response.status, 200);
    const albums = await response.json();
    assert.equal(albums[0].title, 'Standalone album');
    assert.deepEqual(albums[0].formats.sort(), ['cd', 'vinyl']);
    response = await saveLibrary(['digital']);
    assert.equal(response.status, 200, await response.text());
    response = await fetch(`${base}/api/wishlist`);
    assert.deepEqual((await response.json())[0].formats, []);
    response = await saveWish(['cd']);
    assert.equal(response.status, 200, await response.text());
    response = await fetch(`${base}/api/library`);
    assert.deepEqual((await response.json())[0].formats, ['digital']);
    await stop();
    // Without DISCFOLIO_CONFIG_DIR, the database is in .data beside the app.
    await start();
    response = await fetch(`${base}/api/library`);
    assert.deepEqual(await response.json(), []);
    assert.ok(existsSync(join(app, '.data', 'discfolio.sqlite')));
    console.log(
        'Standalone Library, Wishlist, and Edition persistence and offline editing passed.',
    );
} finally {
    await stop();
    if (catalog.listening) await close(catalog);
    await rm(directory, { recursive: true, force: true, maxRetries: 10 });
}
