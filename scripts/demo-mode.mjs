import { spawn } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { tsImport } from 'tsx/esm/api';
import {
    artistRelations,
    artistSourceResponse,
    artworkResponse,
    demoArtworkDirectory,
    downloadDemoArtwork,
} from './demo-artwork.mjs';
import { demoPidFile, removeOldDemoFolders } from './demo-cleanup.mjs';
import {
    claimRecord,
    readRecord,
    recordName,
    removeRecord,
    stopDemo,
    writeRecord,
} from './demo-record.mjs';

const root = process.cwd();
// Outside the per-run temporary folder, so downloads survive restarts.
const artworkDirectory =
    process.env.DISCFOLIO_DEMO_ARTWORK_DIR || demoArtworkDirectory(root);

if (process.argv.includes('--stop')) {
    process.exit((await stopDemo(root)) ? 0 : 1);
}
// Recorded before anything else, so a second demo or shot started meanwhile
// sees this one.
const existing = await claimRecord(
    { status: 'starting', pid: process.pid, startedAt: Date.now() },
    root,
);
if (existing) {
    console.log(
        existing.url
            ? `A demo is already running at ${existing.url} (process ${existing.pid}). Stop it with: npm run demo -- --stop`
            : `A demo is still starting${existing.pid ? ` (process ${existing.pid})` : ''}; wait for it, then use the URL in ${recordName()}. Stop it with: npm run demo -- --stop`,
    );
    process.exit(0);
}
// Day-old temp folders are leftovers from crashes unless their demo.pid
// names a running demo (of this or another checkout).
removeOldDemoFolders();
const {
    demoPageArtistIds,
    failedImageArtist,
    browsePreviewReleaseGroupsByArtist,
    hasPreviewArtwork,
    previewAlbums,
    previewArtistDescriptions,
    previewReleases,
    previewWishlistAlbums,
    browsePreviewReleasesByArtist,
    previewArtistById,
    previewReleaseById,
    previewReleaseGroup,
    previewReleaseIdentification,
    previewReleaseMedia,
    searchPreviewArtists,
    searchPreviewReleaseGroups,
    searchPreviewReleases,
    unreadableItemArtist,
} = await tsImport('../src/demo-mode/fixtures.ts', import.meta.url);
const { loadVerifiedArtistImage } = await tsImport(
    '../src/catalog/artist-image.ts',
    import.meta.url,
);
const { seedDemoDatabase } = await tsImport(
    '../src/demo-mode/seed.ts',
    import.meta.url,
);

const demoSources = {
    failingArtistId: failedImageArtist.id,
    descriptions: previewArtistDescriptions,
};

async function listen(server) {
    await new Promise((resolve, reject) => {
        server.once('error', reject);
        server.listen(0, '127.0.0.1', resolve);
    });
    const address = server.address();
    if (!address || typeof address === 'string')
        throw new Error('Could not determine preview service address.');
    return address.port;
}

async function availablePort() {
    const server = createServer();
    const port = await listen(server);
    await new Promise((resolve, reject) =>
        server.close((error) => (error ? reject(error) : resolve())),
    );
    return port;
}

function json(response, status, value) {
    response.writeHead(status, {
        'Cache-Control': 'no-store',
        'Content-Type': 'application/json',
    });
    response.end(JSON.stringify(value));
}

function offset(url) {
    const value = Number(url.searchParams.get('offset') ?? '0');
    return Number.isInteger(value) && value >= 0 ? value : 0;
}

function limit(url, fallback) {
    const value = Number(url.searchParams.get('limit') ?? String(fallback));
    return Number.isInteger(value) && value > 0 ? value : fallback;
}

/** Ends the last page about only `unreadableItemArtist` with an unreadable item. */
function withUnreadableItem(page, artistIds) {
    const lost =
        page.nextOffset === null &&
        page.items.length > 0 &&
        page.items.every((item) =>
            artistIds(item).includes(unreadableItemArtist.id),
        );
    return lost
        ? { ...page, items: [...page.items, null], total: page.total + 1 }
        : page;
}

function creditedArtistIds(group) {
    return group['artist-credit'].map((credit) => credit.artist.id);
}

function releasePayload(release) {
    const releaseGroup = previewReleaseGroup(release.albumId);
    return {
        id: release.id,
        title: release.title,
        status: release.status,
        date: release.date,
        country: release.country,
        media: previewReleaseMedia(release),
        ...previewReleaseIdentification(release),
        'artist-credit': releaseGroup?.['artist-credit'] ?? [],
        'release-group': releaseGroup
            ? {
                  'primary-type': releaseGroup['primary-type'],
                  'secondary-types': releaseGroup['secondary-types'] ?? [],
              }
            : {},
    };
}

function catalogResponse(request, response) {
    const url = new URL(
        request.url ?? '/',
        `http://${request.headers.host ?? '127.0.0.1'}`,
    );
    const path = url.pathname;
    const releaseGroupMatch =
        /^\/ws\/2\/release-group\/([0-9a-f-]{36})$/iu.exec(path);
    const artistMatch = /^\/ws\/2\/artist\/([0-9a-f-]{36})$/iu.exec(path);
    const releaseMatch = /^\/ws\/2\/release\/([0-9a-f-]{36})$/iu.exec(path);

    const served = path.startsWith('/artwork/')
        ? artworkResponse(artworkDirectory, path.slice('/artwork/'.length))
        : artistSourceResponse(artworkDirectory, url, demoSources);
    if (served) {
        response.writeHead(served.status, {
            'Cache-Control': 'no-store',
            ...(served.contentType && { 'Content-Type': served.contentType }),
        });
        response.end(served.body);
        return;
    }

    if (path === '/ws/2/artist') {
        const page = withUnreadableItem(
            searchPreviewArtists(
                url.searchParams.get('query') ?? '',
                offset(url),
                limit(url, 25),
            ),
            (artist) => [artist.id],
        );
        json(response, 200, { count: page.total, artists: page.items });
        return;
    }
    if (artistMatch) {
        const artist = previewArtistById(artistMatch[1]);
        if (!artist) {
            json(response, 404, { error: 'Preview artist not found.' });
            return;
        }
        json(response, 200, {
            ...artist,
            relations: artistRelations(
                artworkDirectory,
                artist.id,
                demoSources,
            ),
        });
        return;
    }
    if (path === '/ws/2/release-group') {
        if (url.searchParams.has('artist')) {
            const page = withUnreadableItem(
                browsePreviewReleaseGroupsByArtist(
                    url.searchParams.get('artist') ?? '',
                    offset(url),
                    limit(url, 25),
                ),
                creditedArtistIds,
            );
            json(response, 200, {
                'release-group-count': page.total,
                'release-groups': page.items,
            });
        } else {
            const page = withUnreadableItem(
                searchPreviewReleaseGroups(
                    url.searchParams.get('query') ?? '',
                    offset(url),
                    limit(url, 25),
                ),
                creditedArtistIds,
            );
            json(response, 200, {
                count: page.total,
                'release-groups': page.items,
            });
        }
        return;
    }
    if (releaseGroupMatch) {
        const group = previewReleaseGroup(releaseGroupMatch[1]);
        if (!group) {
            json(response, 404, { error: 'Preview album not found.' });
            return;
        }
        json(response, 200, group);
        return;
    }
    if (releaseMatch) {
        const release = previewReleaseById(releaseMatch[1]);
        if (!release) {
            json(response, 404, { error: 'Preview release not found.' });
            return;
        }
        json(response, 200, {
            ...releasePayload(release),
            relations: [],
        });
        return;
    }
    if (path === '/ws/2/release') {
        const rangeOffset = offset(url);
        if (url.searchParams.has('release-group')) {
            const page = searchPreviewReleases(
                { releaseGroupId: url.searchParams.get('release-group') ?? '' },
                rangeOffset,
                limit(url, 100),
            );
            json(response, 200, {
                'release-count': page.total,
                releases: page.items.map(releasePayload),
            });
            return;
        }
        if (url.searchParams.has('artist')) {
            const page = browsePreviewReleasesByArtist(
                url.searchParams.get('artist') ?? '',
                rangeOffset,
                limit(url, 100),
            );
            json(response, 200, {
                'release-count': page.total,
                releases: page.items.map((release) => ({
                    id: release.id,
                    status: release.status,
                    'release-group': { id: release.albumId },
                })),
            });
            return;
        }
        const page = searchPreviewReleases(
            { query: url.searchParams.get('query') ?? '' },
            rangeOffset,
            limit(url, 25),
        );
        json(response, 200, {
            count: page.total,
            releases: page.items.map(releasePayload),
        });
        return;
    }

    json(response, 404, { error: 'Unknown local preview service path.' });
}

async function waitForApp(url, child, childExit) {
    const deadline = Date.now() + 90_000;
    while (Date.now() < deadline) {
        if (child.exitCode !== null || child.signalCode !== null) {
            const result = await childExit;
            throw new Error(
                `Preview application exited (${result.code ?? result.signal}).`,
            );
        }
        try {
            const response = await fetch(url);
            if (response.ok) return;
            if (response.status >= 500)
                throw new Error(
                    `Preview page returned HTTP ${response.status}.`,
                );
        } catch (error) {
            if (error instanceof Error && error.message.startsWith('Preview '))
                throw error;
        }
        await new Promise((resolve) => setTimeout(resolve, 250));
    }
    throw new Error(
        'Preview application did not become ready within 90 seconds.',
    );
}

const temporaryDirectory = await mkdtemp(
    join(tmpdir(), 'discfolio-demo-mode-'),
);
// Lets a later demo of any checkout see that this folder is in use.
await writeFile(join(temporaryDirectory, demoPidFile), String(process.pid));
const configDirectory = join(temporaryDirectory, 'config');
const fontMock = join(temporaryDirectory, 'font-mock.cjs');
writeRecord(
    {
        status: 'starting',
        pid: process.pid,
        startedAt: Date.now(),
        tempDirectory: temporaryDirectory,
    },
    root,
);
let catalog;
let app;
let appExit;
let stopRequested = false;

try {
    await seedDemoDatabase(configDirectory);
    await writeFile(
        fontMock,
        `module.exports = new Proxy({}, { get: () => "@font-face { font-family: 'Inter'; src: local('Arial'); font-weight: 100 900; }" });`,
    );

    catalog = createServer(catalogResponse);
    const catalogPort = await listen(catalog);
    const port = process.env.PORT
        ? Number(process.env.PORT)
        : await availablePort();
    if (!Number.isInteger(port) || port < 1 || port > 65535)
        throw new Error('PORT must be an available TCP port from 1 to 65535.');

    app = spawn(
        process.execPath,
        ['scripts/browser-test-server.mjs', '--dev'],
        {
            cwd: root,
            env: {
                ...process.env,
                PORT: String(port),
                DISCFOLIO_DEMO_MODE: '1',
                DISCFOLIO_CONFIG_DIR: configDirectory,
                DISCFOLIO_NEXT_DIST_DIR:
                    process.env.DISCFOLIO_NEXT_DIST_DIR || 'demo',
                DISCFOLIO_MUSICBRAINZ_URL: `http://127.0.0.1:${catalogPort}/ws/2/`,
                DISCFOLIO_ARTWORK_URL: `http://127.0.0.1:${catalogPort}/artwork/`,
                DISCFOLIO_WIKIDATA_URL: `http://127.0.0.1:${catalogPort}/wikidata/`,
                DISCFOLIO_COMMONS_URL: `http://127.0.0.1:${catalogPort}/commons/`,
                DISCFOLIO_WIKIPEDIA_URL: `http://127.0.0.1:${catalogPort}/wikipedia/`,
                NEXT_FONT_GOOGLE_MOCKED_RESPONSES: fontMock,
                NEXT_TELEMETRY_DISABLED: '1',
            },
            stdio: 'inherit',
            windowsHide: true,
        },
    );
    appExit = new Promise((resolve, reject) => {
        app.once('error', reject);
        app.once('exit', (code, signal) => resolve({ code, signal }));
    });
    const stopApp = () => {
        stopRequested = true;
        if (app.exitCode === null && app.signalCode === null)
            app.kill('SIGTERM');
    };
    process.once('SIGINT', stopApp);
    process.once('SIGTERM', stopApp);

    const previewUrl = `http://127.0.0.1:${port}/demo`;
    await waitForApp(previewUrl, app, appExit);
    writeRecord(
        {
            status: 'ready',
            url: previewUrl,
            pid: process.pid,
            tempDirectory: temporaryDirectory,
        },
        root,
    );
    console.log(`Demo mode is ready at ${previewUrl}`);
    // In the background: start-up time is unchanged, and offline it only logs.
    const artworkItems = [
        ...[...previewAlbums, ...previewWishlistAlbums]
            .filter((album) => hasPreviewArtwork('release-group', album.id))
            .map((album) => ({ kind: 'release-group', id: album.id })),
        ...previewReleases
            .filter((release) => hasPreviewArtwork('release', release.id))
            .map((release) => ({ kind: 'release', id: release.id })),
        ...demoPageArtistIds.map((id) => ({ kind: 'artist', id })),
    ];
    // Tests set DISCFOLIO_DEMO_ARTWORK_DOWNLOAD=0 so they never reach the network.
    if (process.env.DISCFOLIO_DEMO_ARTWORK_DOWNLOAD !== '0')
        void downloadDemoArtwork({
            dir: artworkDirectory,
            items: artworkItems,
            // The app's own loader: same licence and identity checks, and
            // MusicBrainz requests at most one per second.
            loadArtistImage: loadVerifiedArtistImage,
            onProgress: (message) => console.log(message),
        }).catch(() => undefined);
    const result = await appExit;
    if (!stopRequested && result.code !== 0)
        throw new Error(
            `Preview application exited (${result.code ?? result.signal}).`,
        );
} finally {
    if (readRecord(root)?.pid === process.pid) removeRecord(root);
    if (app && app.exitCode === null && app.signalCode === null) {
        app.kill('SIGTERM');
        await appExit?.catch(() => undefined);
    }
    if (catalog?.listening) {
        catalog.closeAllConnections();
        await new Promise((resolve, reject) =>
            catalog.close((error) => (error ? reject(error) : resolve())),
        );
    }
    await rm(temporaryDirectory, { recursive: true, force: true });
}
