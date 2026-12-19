import { spawn } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { MikroORM } from '@mikro-orm/sqlite';
import { createDatabaseConfig } from '../src/db/config.ts';
import {
    previewAlbums,
    previewArtist,
    previewEditionIds,
    previewImage,
    previewNamedEditionId,
    previewReleaseGroups,
    previewReleases,
} from '../src/demo-mode/fixtures.ts';

const root = process.cwd();
const pixel = Buffer.from(previewImage, 'base64');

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

function catalogResponse(request, response) {
    const url = new URL(request.url ?? '/', 'http://127.0.0.1');
    const path = url.pathname;
    const album = previewAlbums.find(
        (item) => item.id === path.slice('/ws/2/release-group/'.length),
    );

    if (path.startsWith('/artwork/')) {
        response.writeHead(200, {
            'Cache-Control': 'public, max-age=60',
            'Content-Length': pixel.length,
            'Content-Type': 'image/png',
        });
        response.end(pixel);
        return;
    }

    if (path === '/ws/2/artist') {
        json(response, 200, { count: 1, artists: [previewArtist] });
        return;
    }
    if (path === `/ws/2/artist/${previewArtist.id}`) {
        json(response, 200, previewArtist);
        return;
    }
    if (path === '/ws/2/release-group') {
        if (url.searchParams.has('artist')) {
            const groups = previewReleaseGroups.filter(
                (group) => group['primary-type'] === 'Album',
            );
            const offset = Number(url.searchParams.get('offset') ?? '0');
            json(response, 200, {
                'release-group-count': groups.length,
                'release-groups': groups.slice(offset, offset + 25),
            });
        } else {
            json(response, 200, {
                count: previewReleaseGroups.length,
                'release-groups': previewReleaseGroups,
            });
        }
        return;
    }
    if (path.startsWith('/ws/2/release-group/')) {
        if (!album) {
            json(response, 404, { error: 'Preview album not found.' });
            return;
        }
        json(
            response,
            200,
            previewReleaseGroups.find((group) => group.id === album.id),
        );
        return;
    }
    if (path === '/ws/2/release') {
        const releaseGroupId = url.searchParams.get('release-group');
        if (releaseGroupId) {
            const releases = previewReleases.filter(
                (release) => release.albumId === releaseGroupId,
            );
            json(response, 200, {
                'release-count': releases.length,
                releases: releases.map(({ id, status }) => ({ id, status })),
            });
            return;
        }
        const artistId = url.searchParams.get('artist');
        if (artistId) {
            const releases = previewReleases.filter((release) =>
                previewAlbums.some(
                    (item) =>
                        item.id === release.albumId &&
                        item.artistId === artistId,
                ),
            );
            json(response, 200, {
                'release-count': releases.length,
                releases: releases.map((release) => ({
                    id: release.id,
                    status: release.status,
                    'release-group': { id: release.albumId },
                })),
            });
            return;
        }
        const query = url.searchParams.get('query') ?? '';
        const id = query.startsWith('rgid:') ? query.slice(5) : '';
        const releases = previewReleases
            .filter((release) => release.albumId === id)
            .map((release) => {
                const releaseGroup = previewReleaseGroups.find(
                    (group) => group.id === release.albumId,
                );
                return {
                    id: release.id,
                    title: release.title,
                    status: release.status,
                    date: release.date,
                    country: release.country,
                    media: [{ format: release.format }],
                    'release-group': releaseGroup
                        ? {
                              'primary-type': releaseGroup['primary-type'],
                              'secondary-types':
                                  releaseGroup['secondary-types'] ?? [],
                          }
                        : undefined,
                };
            });
        json(response, 200, { count: releases.length, releases });
        return;
    }

    json(response, 404, { error: 'Unknown local preview service path.' });
}

async function seedDatabase(configDirectory) {
    const config = createDatabaseConfig(configDirectory);
    const orm = await MikroORM.init({
        ...config,
        migrations: { ...config.migrations, snapshot: false },
    });
    try {
        await orm.migrator.up();
        const db = orm.em.getConnection();
        for (const album of previewAlbums.filter(
            (item) => item.primaryType === 'Album',
        )) {
            const credits = JSON.stringify([
                {
                    id: album.artistId,
                    name: album.artistName,
                    joinPhrase: '',
                },
            ]);
            const catalogFormats = JSON.stringify(
                previewReleases
                    .filter(
                        (release) =>
                            release.albumId === album.id && release.standard,
                    )
                    .flatMap((release) => release.formats),
            );
            await db.execute(
                `insert into saved_albums
                    (id, title, artist, year, credits, catalog_formats)
                 values (?, ?, ?, ?, ?, ?)`,
                [
                    album.id,
                    album.title,
                    album.artistName,
                    album.firstReleaseDate.slice(0, 4),
                    credits,
                    catalogFormats,
                ],
            );
            if (album.id === previewAlbums[0].id) {
                await db.execute(
                    'update saved_albums set metadata_values = ? where id = ?',
                    [
                        JSON.stringify({
                            title: {
                                user: album.title,
                                musicbrainz: `${album.title} (catalog title)`,
                            },
                            artist: { unknown: album.artistName },
                            year: {
                                unknown: album.firstReleaseDate.slice(0, 4),
                            },
                        }),
                        album.id,
                    ],
                );
            }

            const standardEditionId =
                album.id === previewAlbums[0].id
                    ? previewEditionIds.antennaBloomStandard
                    : album.id === previewAlbums[1].id
                      ? previewEditionIds.silentGeometryStandard
                      : previewEditionIds.weatherStandard;
            await db.execute(
                `insert into editions
                    (id, album_id, name, normalized_name, is_standard)
                 values (?, ?, null, '', 1)`,
                [standardEditionId, album.id],
            );
            await db.execute(
                `insert into release_discovery
                    (album_id, completed_at, token, next_offset, incomplete)
                 values (?, ?, null, null, 0)`,
                [album.id, new Date().toISOString()],
            );
            await db.execute(
                'insert into cached_artwork (source, content_type, data) values (?, ?, ?)',
                [`group:${album.id}`, 'image/png', previewImage],
            );
        }

        await db.execute(
            `insert into editions
                (id, album_id, name, normalized_name, is_standard)
             values (?, ?, ?, ?, 0)`,
            [
                previewNamedEditionId,
                previewAlbums[0].id,
                'Anniversary Edition',
                'anniversary edition',
            ],
        );
        await db.execute(
            `insert into named_editions
                (id, album_id, name, normalized_name, library_formats,
                 wishlist_formats, catalog_formats)
             values (?, ?, ?, ?, null, null, '[]')`,
            [
                previewNamedEditionId,
                previewAlbums[0].id,
                'Anniversary Edition',
                'anniversary edition',
            ],
        );

        for (const release of previewReleases) {
            await db.execute(
                `insert into catalog_releases
                    (id, album_id, title, status, date, country, formats,
                     vinyl_sizes, vinyl_count, lp_count, media_known,
                     classifications, uncertain, edition_id, standard)
                 values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)`,
                [
                    release.id,
                    release.albumId,
                    release.title,
                    release.status,
                    release.date,
                    release.country,
                    JSON.stringify(release.formats),
                    JSON.stringify(release.vinylSizes),
                    release.vinylCount,
                    release.lpCount,
                    release.mediaKnown ? 1 : 0,
                    JSON.stringify(release.classifications),
                    release.editionId,
                    release.standard ? 1 : 0,
                ],
            );
        }

        const copies = [
            {
                id: '00000000-0000-4000-8000-000000000301',
                albumId: previewAlbums[0].id,
                editionId: previewEditionIds.antennaBloomStandard,
                format: 'cd',
            },
            {
                id: '00000000-0000-4000-8000-000000000302',
                albumId: previewAlbums[0].id,
                editionId: previewEditionIds.antennaBloomStandard,
                format: 'vinyl',
            },
            {
                id: '00000000-0000-4000-8000-000000000303',
                albumId: previewAlbums[0].id,
                editionId: previewEditionIds.antennaBloomAnniversary,
                format: 'digital',
            },
            {
                id: '00000000-0000-4000-8000-000000000304',
                albumId: previewAlbums[1].id,
                editionId: previewEditionIds.silentGeometryStandard,
                format: 'cassette',
            },
        ];
        for (const copy of copies) {
            await db.execute(
                `insert into copies
                    (id, album_id, edition_id, release_id, format)
                 values (?, ?, ?, null, ?)`,
                [copy.id, copy.albumId, copy.editionId, copy.format],
            );
        }

        const wishes = [
            {
                id: '00000000-0000-4000-8000-000000000401',
                albumId: previewAlbums[0].id,
                editionId: previewEditionIds.antennaBloomStandard,
                formats: ['cassette'],
            },
            {
                id: '00000000-0000-4000-8000-000000000402',
                albumId: previewAlbums[2].id,
                editionId: previewEditionIds.weatherStandard,
                formats: [],
            },
        ];
        for (const wish of wishes) {
            await db.execute(
                `insert into wishlist_selections
                    (id, album_id, edition_id, release_id, formats)
                 values (?, ?, ?, null, ?)`,
                [
                    wish.id,
                    wish.albumId,
                    wish.editionId,
                    JSON.stringify(wish.formats),
                ],
            );
        }
    } finally {
        await orm.close();
    }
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
const configDirectory = join(temporaryDirectory, 'config');
const fontMock = join(temporaryDirectory, 'font-mock.cjs');
let catalog;
let app;
let appExit;
let stopRequested = false;

try {
    await seedDatabase(configDirectory);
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

    app = spawn(process.execPath, ['scripts/browser-test-server.mjs'], {
        cwd: root,
        env: {
            ...process.env,
            PORT: String(port),
            DISCFOLIO_DEMO_MODE: '1',
            DISCFOLIO_CONFIG_DIR: configDirectory,
            DISCFOLIO_MUSICBRAINZ_URL: `http://127.0.0.1:${catalogPort}/ws/2/`,
            DISCFOLIO_ARTWORK_URL: `http://127.0.0.1:${catalogPort}/artwork/`,
            NEXT_FONT_GOOGLE_MOCKED_RESPONSES: fontMock,
            NEXT_TELEMETRY_DISABLED: '1',
        },
        stdio: 'inherit',
    });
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
    console.log(`Demo mode is ready at ${previewUrl}`);
    const result = await appExit;
    if (!stopRequested && result.code !== 0)
        throw new Error(
            `Preview application exited (${result.code ?? result.signal}).`,
        );
} finally {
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
