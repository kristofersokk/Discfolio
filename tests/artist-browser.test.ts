import assert from 'node:assert/strict';
import { spawn, type ChildProcess } from 'node:child_process';
import { once } from 'node:events';
import { cp, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import { chromium } from 'playwright';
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
import { Migration012PreserveMetadataProvenance } from '../migrations/012-preserve-metadata-provenance.ts';
import { Migration013CollectionEntryDates } from '../migrations/013-collection-entry-dates.ts';
import { Migration014ReleaseDetailMetadata } from '../migrations/014-release-detail-metadata.ts';
import { Migration015CacheCatalogSearchPages } from '../migrations/015-cache-catalog-search-pages.ts';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const artistId = '00000000-0000-0000-0000-000000000090';
const pixel = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/l3sAAAAASUVORK5CYII=',
    'base64',
);
const albumId = (number: number) =>
    `00000000-0000-0000-0000-${String(number).padStart(12, '0')}`;
const group = (
    number: number,
    title: string,
    year: string | null,
    extra: Record<string, unknown> = {},
) => ({
    id: albumId(number),
    title,
    'primary-type': 'Album',
    'first-release-date': year,
    'artist-credit': [{ artist: { id: artistId, name: 'Thom Yorke' } }],
    ...extra,
});
const pages = [
    [
        group(1, 'Later', '2005'),
        group(2, 'Pseudo', '1990'),
        group(3, 'Solo track', '1991', {
            'artist-credit': [
                { artist: { id: albumId(91), name: 'Someone else' } },
            ],
        }),
        group(4, 'Single', '1992', { 'primary-type': 'Single' }),
    ],
    [
        group(5, 'Earlier collaboration', '1999', {
            'artist-credit': [
                {
                    artist: { id: albumId(91), name: 'Collaborator' },
                    joinphrase: ' & ',
                },
                { artist: { id: artistId, name: 'Thom Yorke' } },
            ],
        }),
        group(6, 'Unknown', null),
        group(7, 'Another later', '2005'),
        group(8, 'Another unknown', null),
        group(9, 'Mixed releases', '2005'),
    ],
];
const discographyGroups = [
    ...pages[0]!,
    pages[1]![0]!,
    ...Array.from({ length: 20 }, (_, index) =>
        group(100 + index, `Filler ${index}`, '2000', {
            'primary-type': 'Single',
        }),
    ),
    ...pages[1]!.slice(1),
    group(120, 'Last filler', '2000', { 'primary-type': 'Single' }),
];
const savedOnly = group(10, 'Saved collaboration', '1998', {
    'artist-credit': [
        {
            artist: { id: albumId(91), name: 'Collaborator' },
            joinphrase: ' & ',
        },
        { artist: { id: artistId, name: 'Thom Yorke' } },
    ],
});
const namesake = group(11, 'Namesake album', '1997', {
    'artist-credit': [{ artist: { id: albumId(92), name: 'Thom Yorke' } }],
});

test(
    'unified search finds Artists and preserves browser search behavior',
    { timeout: 150_000 },
    async () => {
        const directory = await mkdtemp(join(tmpdir(), 'discfolio-artist-'));
        const project = join(directory, 'app');
        let child: ChildProcess | undefined;
        let failSecondPage = true;
        let omitCreditsOnce = true;
        let catalogOffline = false;
        const catalogRequests: {
            at: number;
            path: string;
            agent: string | undefined;
        }[] = [];
        const releaseEligibilityRequests: string[] = [];
        const artistReleaseBatchOffsets: number[] = [];
        const artistDiscographyOffsets: number[] = [];
        const catalog = createServer((request, response) => {
            const url = new URL(request.url ?? '/', 'http://localhost');
            if (url.pathname.startsWith('/artwork/')) {
                if (catalogOffline) {
                    response.writeHead(500).end();
                } else if (url.pathname.includes(albumId(10))) {
                    response
                        .writeHead(200, { 'Content-Type': 'image/png' })
                        .end(pixel);
                } else {
                    response.writeHead(404).end();
                }
                return;
            }
            catalogRequests.push({
                at: performance.now(),
                path: url.pathname,
                agent: request.headers['user-agent'],
            });
            response.setHeader('Content-Type', 'application/json');
            if (catalogOffline) {
                response.writeHead(500).end('{}');
                return;
            }
            if (url.pathname.endsWith('/artist')) {
                assert.match(
                    url.searchParams.get('query') ?? '',
                    /\(artist:[^*]+\* OR alias:[^*]+\*\)/u,
                );
                const second = url.searchParams.get('offset') === '1';
                response.end(
                    JSON.stringify({
                        count: 2,
                        artists: second
                            ? [
                                  {
                                      id: albumId(92),
                                      name: 'Thomas',
                                      disambiguation: 'Another artist',
                                  },
                              ]
                            : [
                                  {
                                      id: artistId,
                                      name: 'Thom Yorke',
                                      disambiguation: 'Radiohead singer',
                                      country: 'GB',
                                      type: 'Person',
                                  },
                              ],
                    }),
                );
            } else if (
                url.pathname.endsWith(`/artist/${artistId}`) ||
                url.pathname.endsWith(`/artist/${albumId(92)}`)
            ) {
                const empty = url.pathname.endsWith(`/artist/${albumId(92)}`);
                response.end(
                    JSON.stringify({
                        id: empty ? albumId(92) : artistId,
                        name: empty ? 'Thomas' : 'Thom Yorke',
                    }),
                );
            } else if (
                url.pathname.endsWith('/release-group') &&
                url.searchParams.has('artist')
            ) {
                const offset = Number(url.searchParams.get('offset'));
                if (url.searchParams.get('artist') === artistId)
                    artistDiscographyOffsets.push(offset);
                if (url.searchParams.get('artist') === albumId(92)) {
                    response.end(
                        JSON.stringify({
                            'release-group-count': 0,
                            'release-groups': [],
                        }),
                    );
                    return;
                }
                if (offset > 0 && failSecondPage) {
                    failSecondPage = false;
                    response.writeHead(500).end('{}');
                    return;
                }
                assert.equal(url.searchParams.get('limit'), '25');
                assert.equal(url.searchParams.get('inc'), 'artist-credits');
                const groups = discographyGroups.slice(offset, offset + 25);
                if (offset > 0 && omitCreditsOnce && groups[1]) {
                    omitCreditsOnce = false;
                    groups[1] = {
                        ...groups[1],
                        'artist-credit': [],
                    };
                }
                response.end(
                    JSON.stringify({
                        'release-group-count': discographyGroups.length,
                        'release-groups': groups,
                    }),
                );
            } else if (
                url.pathname.endsWith('/release') &&
                url.searchParams.has('artist')
            ) {
                assert.equal(url.searchParams.get('limit'), '100');
                assert.equal(url.searchParams.get('inc'), 'release-groups');
                const releaseOffset = Number(url.searchParams.get('offset'));
                artistReleaseBatchOffsets.push(releaseOffset);
                response.end(
                    JSON.stringify({
                        'release-count': 5,
                        releases:
                            releaseOffset === 0
                                ? [
                                      {
                                          status: 'Promotion',
                                          'release-group': {
                                              id: albumId(1),
                                          },
                                      },
                                      {
                                          status: 'Pseudo-Release',
                                          'release-group': {
                                              id: albumId(2),
                                          },
                                      },
                                      {
                                          status: 'Official',
                                          'release-group': {
                                              id: albumId(5),
                                          },
                                      },
                                  ]
                                : releaseOffset === 3
                                  ? [
                                        {
                                            status: 'Bootleg',
                                            'release-group': {
                                                id: albumId(7),
                                            },
                                        },
                                        {
                                            status: null,
                                            'release-group': {
                                                id: albumId(8),
                                            },
                                        },
                                    ]
                                  : [],
                    }),
                );
            } else if (
                url.pathname.endsWith('/release') &&
                url.searchParams.has('release-group')
            ) {
                const album = url.searchParams.get('release-group');
                if (album) releaseEligibilityRequests.push(album);
                if (album === albumId(9)) {
                    response.end(
                        JSON.stringify({
                            'release-count': 2,
                            releases: [
                                {
                                    status:
                                        url.searchParams.get('offset') === '0'
                                            ? 'Pseudo-Release'
                                            : 'Official',
                                },
                            ],
                        }),
                    );
                    return;
                }
                response.end(
                    JSON.stringify({
                        'release-count': album === albumId(6) ? 0 : 1,
                        releases:
                            album === albumId(6)
                                ? []
                                : [
                                      {
                                          status:
                                              album === albumId(2) ||
                                              album === albumId(3)
                                                  ? 'Pseudo-Release'
                                                  : album === albumId(8)
                                                    ? null
                                                    : album === albumId(7)
                                                      ? 'Bootleg'
                                                      : 'Official',
                                      },
                                  ],
                    }),
                );
            } else if (url.pathname.endsWith(`/release-group/${albumId(5)}`)) {
                response.end(JSON.stringify(pages[1]![0]));
            } else if (url.pathname.endsWith(`/release-group/${albumId(2)}`)) {
                response.end(JSON.stringify(pages[0]![1]));
            } else if (url.pathname.endsWith(`/release-group/${albumId(1)}`)) {
                response.end(
                    JSON.stringify(
                        group(1, 'Later', '2005', {
                            'artist-credit': [
                                {
                                    artist: {
                                        id: albumId(92),
                                        name: 'Thom Yorke',
                                    },
                                },
                            ],
                        }),
                    ),
                );
            } else if (url.pathname.endsWith(`/release-group/${albumId(3)}`)) {
                response.end(JSON.stringify(group(3, 'Solo track', '1991')));
            } else if (url.pathname.endsWith(`/release-group/${albumId(10)}`)) {
                response.end(JSON.stringify(savedOnly));
            } else if (url.pathname.endsWith(`/release-group/${albumId(11)}`)) {
                response.end(JSON.stringify(namesake));
            } else {
                response.end(
                    JSON.stringify({
                        count: 1,
                        'release-groups': [pages[1]![0]],
                    }),
                );
            }
        });
        catalog.listen(0, '127.0.0.1');
        await once(catalog, 'listening');
        const address = catalog.address();
        assert.ok(address && typeof address !== 'string');
        const reserve = createServer();
        reserve.listen(0, '127.0.0.1');
        await once(reserve, 'listening');
        const appAddress = reserve.address();
        assert.ok(appAddress && typeof appAddress !== 'string');
        const port = appAddress.port;
        await new Promise<void>((done) => reserve.close(() => done()));
        try {
            await cp(join(root, 'src'), join(project, 'src'), {
                recursive: true,
            });
            await cp(join(root, 'public'), join(project, 'public'), {
                recursive: true,
            });
            for (const name of [
                'package.json',
                'package-lock.json',
                'next.config.ts',
                'postcss.config.mjs',
                'tsconfig.json',
                'tsconfig.isolated.json',
            ])
                await cp(join(root, name), join(project, name));
            await symlink(
                join(root, 'node_modules'),
                join(project, 'node_modules'),
                'junction',
            );
            const fontMock = join(directory, 'font.cjs');
            await writeFile(
                fontMock,
                `module.exports = new Proxy({}, { get: () => "@font-face { font-family: 'Inter'; src: url(https://example.invalid/inter.woff2) format('woff2'); font-weight: 100 900; }" });`,
            );
            const orm = await MikroORM.init({
                ...createDatabaseConfig(join(directory, 'config')),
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
                        {
                            name: '014-release-detail-metadata',
                            class: Migration014ReleaseDetailMetadata,
                        },
                        {
                            name: '015-cache-catalog-search-pages',
                            class: Migration015CacheCatalogSearchPages,
                        },
                    ],
                },
            });
            try {
                await orm.migrator.up();
            } finally {
                await orm.close();
            }
            child = spawn(
                process.execPath,
                [join(root, 'scripts', 'browser-test-server.mjs')],
                {
                    cwd: project,
                    env: {
                        ...process.env,
                        PORT: String(port),
                        DISCFOLIO_CONFIG_DIR: join(directory, 'config'),
                        DISCFOLIO_MUSICBRAINZ_URL: `http://127.0.0.1:${address.port}/ws/2/`,
                        DISCFOLIO_ARTWORK_URL: `http://127.0.0.1:${address.port}/artwork/`,
                        NEXT_FONT_GOOGLE_MOCKED_RESPONSES: fontMock,
                        NEXT_TELEMETRY_DISABLED: '1',
                    },
                    stdio: 'ignore',
                },
            );
            const base = `http://127.0.0.1:${port}`;
            for (let attempt = 0; ; attempt++) {
                if (attempt > 120 || child.exitCode !== null)
                    throw new Error('Test application failed to start');
                try {
                    if ((await fetch(base)).ok) break;
                } catch {}
                await new Promise((done) => setTimeout(done, 250));
            }
            const browser = await chromium.launch();
            try {
                const page = await browser.newPage();
                await page.route('**/api/artists/*/image', (route) =>
                    route.fulfill({
                        json: {
                            contentType: 'image/png',
                            data: pixel.toString('base64'),
                            credit: 'Portrait photographer',
                            license: 'CC BY 4.0',
                            licenseUrl:
                                'https://creativecommons.org/licenses/by/4.0/',
                            sourceUrl:
                                'https://commons.wikimedia.org/wiki/File:Portrait.png',
                        },
                    }),
                );
                for (const [list, body] of [
                    ['library', { mode: 'add', formats: ['cd'] }],
                    ['wishlist', { action: 'save', formats: [] }],
                ] as const) {
                    const response = await page.request.put(
                        `${base}/api/${list}/${albumId(5)}`,
                        { data: body },
                    );
                    assert.equal(response.status(), 200);
                }
                for (const number of [10, 11]) {
                    const response = await page.request.post(
                        `${base}/api/albums/${albumId(number)}/editions`,
                        {
                            data: {
                                action: 'create',
                                name: 'Deluxe',
                                list: 'wishlist',
                                formats: [],
                            },
                        },
                    );
                    assert.equal(response.status(), 200);
                }
                assert.equal(
                    (
                        await page.request.put(
                            `${base}/api/wishlist/${albumId(2)}`,
                            {
                                data: { action: 'save', formats: [] },
                            },
                        )
                    ).status(),
                    200,
                );
                assert.equal(
                    (
                        await page.request.put(
                            `${base}/api/library/${albumId(1)}`,
                            {
                                data: { mode: 'add', formats: ['vinyl'] },
                            },
                        )
                    ).status(),
                    200,
                );
                assert.equal(
                    (
                        await page.request.put(
                            `${base}/api/wishlist/${albumId(3)}`,
                            {
                                data: { action: 'save', formats: [] },
                            },
                        )
                    ).status(),
                    200,
                );
                await page.setViewportSize({ width: 390, height: 844 });
                await page.goto(`${base}/search`);
                const longName = 'UnbrokenArtistName'.repeat(20);
                const checkReflow = async (view: string) => {
                    // 640 CSS pixels is the effective width at 200% zoom on a 1280px screen.
                    for (const width of [320, 640, 768, 1280]) {
                        await page.setViewportSize({ width, height: 900 });
                        assert.equal(
                            await page.evaluate(
                                () =>
                                    document.documentElement.scrollWidth <=
                                    window.innerWidth,
                            ),
                            true,
                            `${view} overflows at ${width}px`,
                        );
                    }
                };
                await page.route('https://coverartarchive.org/**', (route) =>
                    route.fulfill({ status: 404 }),
                );
                await page.route('**/api/artists/search?*', (route) =>
                    route.fulfill({
                        json: { artists: [], nextOffset: null },
                    }),
                );
                await page.route('**/api/albums/search?*', (route) =>
                    route.fulfill({
                        json: {
                            albums: [
                                {
                                    id: albumId(94),
                                    title: `Album${longName}`,
                                    artist: longName,
                                    year: null,
                                    credits: [
                                        {
                                            id: albumId(93),
                                            name: longName,
                                            joinPhrase: '',
                                        },
                                    ],
                                },
                            ],
                            nextOffset: null,
                        },
                    }),
                );
                await page.getByLabel('Artist or album').fill('long');
                await page.getByLabel('Artist or album').press('Enter');
                const albumResults = page.getByRole('list', {
                    name: 'Album results',
                });
                await albumResults.getByText('No artwork').waitFor();
                await checkReflow('Album results');
                const albumLink = albumResults.getByRole('link', {
                    name: new RegExp(`Album${longName}`),
                });
                await albumLink.focus();
                assert.equal(
                    await albumLink.evaluate(
                        (element) => getComputedStyle(element).outlineWidth,
                    ),
                    '3px',
                );
                const albumUrl = new URL(
                    (await albumLink.getAttribute('href'))!,
                    base,
                );
                assert.equal(albumUrl.pathname, `/albums/${albumId(94)}`);
                const returnTo = new URL(
                    albumUrl.searchParams.get('returnTo')!,
                    base,
                );
                assert.equal(returnTo.pathname, '/search');
                assert.equal(returnTo.searchParams.get('q'), 'long');
                await page.unroute('**/api/albums/search?*');
                await page.route('**/api/artists/search?*', (route) =>
                    route.fulfill({
                        json: {
                            artists: [
                                {
                                    id: albumId(93),
                                    name: longName,
                                    disambiguation: 'Independent artist',
                                    type: 'Person',
                                    country: 'GB',
                                },
                            ],
                            nextOffset: null,
                        },
                    }),
                );
                await page.getByLabel('Artist or album').fill('long');
                await page.getByLabel('Artist or album').press('Enter');
                await page
                    .getByRole('list', { name: 'Artist results' })
                    .getByRole('link', { name: new RegExp(longName) })
                    .waitFor();
                await checkReflow('Artist results');
                await page.unroute('**/api/artists/search?*');
                await page.route(`**/api/artists/${albumId(93)}`, (route) =>
                    route.fulfill({
                        json: {
                            id: albumId(93),
                            name: longName,
                            disambiguation: null,
                            type: 'Person',
                            country: 'GB',
                        },
                    }),
                );
                await page.route(
                    `**/api/artists/${albumId(93)}/albums?*`,
                    (route) =>
                        route.fulfill({
                            json: {
                                albums: [
                                    {
                                        id: albumId(94),
                                        title: `Album${longName}`,
                                        artist: longName,
                                        year: null,
                                        credits: [
                                            {
                                                id: albumId(93),
                                                name: longName,
                                                joinPhrase: '',
                                            },
                                        ],
                                    },
                                ],
                                ineligibleIds: [],
                                nextOffset: null,
                                total: 1,
                            },
                        }),
                );
                await page
                    .getByRole('list', { name: 'Artist results' })
                    .getByRole('link', { name: new RegExp(longName) })
                    .click();
                await page.getByRole('heading', { name: longName }).waitFor();
                await page
                    .getByRole('list', { name: 'Discography' })
                    .getByText('No artwork')
                    .waitFor();
                await checkReflow('Discography');
                assert.equal(
                    await page
                        .getByRole('list', { name: 'Discography' })
                        .getByRole('link', {
                            name: `Album${longName}`,
                            exact: true,
                        })
                        .getAttribute('href'),
                    `/albums/${albumId(94)}?returnTo=%2Fartists%2F${albumId(93)}&fromArtist=${albumId(93)}`,
                );
                await page.goto(`${base}/search`);
                await page.setViewportSize({ width: 390, height: 844 });
                await page.getByLabel('Artist or album').fill('radio');
                await page.getByLabel('Artist or album').press('Enter');
                await page
                    .getByRole('link', {
                        name: /Thom Yorke.*Radiohead singer/u,
                    })
                    .waitFor({ timeout: 15_000 });
                await page
                    .getByRole('button', { name: 'Load more artists' })
                    .click();
                await page
                    .getByRole('link', { name: /Thomas.*Another artist/u })
                    .waitFor({ timeout: 15_000 });
                await page.evaluate(() => {
                    document.body.style.zoom = '2';
                });
                assert.equal(
                    await page.evaluate(
                        () =>
                            document.documentElement.scrollWidth <=
                            window.innerWidth,
                    ),
                    true,
                );
                await page.evaluate(() => {
                    document.body.style.zoom = '';
                });
                let fault = true;
                await page.route('**/api/artists/search?*', async (route) => {
                    const query = new URL(
                        route.request().url(),
                    ).searchParams.get('q');
                    if (query === 'fault') {
                        if (fault) {
                            fault = false;
                            await route.fulfill({
                                status: 500,
                                json: {
                                    error: 'Search unavailable. Please retry.',
                                },
                            });
                        } else {
                            await route.fulfill({
                                json: { artists: [], nextOffset: null },
                            });
                        }
                    } else if (query === 'stale') {
                        await new Promise((done) => setTimeout(done, 2500));
                        await route
                            .fulfill({
                                json: {
                                    artists: [
                                        {
                                            id: albumId(93),
                                            name: 'Stale artist',
                                            disambiguation: null,
                                            type: null,
                                            country: null,
                                        },
                                    ],
                                    nextOffset: null,
                                },
                            })
                            .catch(() => {});
                    } else if (query === 'debounce') {
                        await route.fulfill({
                            json: { artists: [], nextOffset: null },
                        });
                    } else await route.continue();
                });
                let debouncedRequest = false;
                page.on('request', (request) => {
                    if (request.url().includes('q=debounce'))
                        debouncedRequest = true;
                });
                await page.getByLabel('Artist or album').fill('debounce');
                await page.waitForTimeout(700);
                assert.equal(debouncedRequest, false);
                await page
                    .getByText('No artists found.')
                    .waitFor({ timeout: 5000 });
                assert.equal(debouncedRequest, true);
                await page.getByLabel('Artist or album').fill('fault');
                await page.getByLabel('Artist or album').press('Enter');
                await page
                    .getByText('Search unavailable. Please retry.')
                    .waitFor();
                await page
                    .getByRole('button', { name: 'Retry artist search' })
                    .click();
                await page.getByText('No artists found.').waitFor();
                await page.getByLabel('Artist or album').fill('stale');
                await page.getByLabel('Artist or album').press('Enter');
                await page.getByLabel('Artist or album').fill('radio');
                await page.getByLabel('Artist or album').press('Enter');
                await page
                    .getByRole('link', {
                        name: /Thom Yorke.*Radiohead singer/u,
                    })
                    .waitFor({ timeout: 15_000 });
                await page.waitForTimeout(3000);
                assert.equal(await page.getByText('Stale artist').count(), 0);
                await page.unroute('**/api/artists/search?*');
                assert.equal(
                    await page.getByLabel('Artist or album').inputValue(),
                    'radio',
                );
                const savedArtwork = await page.request.get(
                    `${base}/api/albums/${albumId(10)}/artwork`,
                );
                assert.equal(savedArtwork.status(), 200);
                await page.getByLabel('Artist or album').press('Enter');
                await page
                    .getByRole('link', {
                        name: /Thom Yorke.*Radiohead singer/u,
                    })
                    .click();
                await page
                    .getByRole('heading', { name: 'Thom Yorke' })
                    .waitFor({ timeout: 15_000 });
                await page
                    .getByRole('img', { name: 'Thom Yorke' })
                    .waitFor({ timeout: 15_000 });
                await page.getByText('Portrait photographer').waitFor();
                await page
                    .getByText('Later', { exact: true })
                    .waitFor({ timeout: 15_000 });
                await page
                    .getByRole('alert')
                    .getByText(/HTTP 500/u)
                    .waitFor({ timeout: 15_000 });
                assert.match(
                    await page.getByRole('status').innerText(),
                    /incomplete.*25 of 30/iu,
                );
                const discography = page.getByRole('list', {
                    name: 'Discography',
                });
                await page.getByLabel('Filter discography').fill('Later');
                await page.waitForFunction(
                    () =>
                        document
                            .querySelector('[aria-label="Discography"]')
                            ?.querySelectorAll('li').length === 1,
                );
                assert.deepEqual(
                    await discography.locator('strong').allTextContents(),
                    ['Later'],
                );
                assert.match(
                    await page.getByRole('status').innerText(),
                    /incomplete.*25 of 30/iu,
                );
                await page.getByLabel('Filter discography').fill('');
                const pendingSaved = page
                    .getByRole('listitem')
                    .filter({ hasText: 'Saved collaboration' });
                await pendingSaved.getByText('On Wishlist').waitFor();
                assert.equal(
                    await pendingSaved.getByText('Saved-only').count(),
                    0,
                );
                assert.equal(await page.getByText('Namesake album').count(), 0);
                await page
                    .getByRole('button', { name: 'Retry', exact: true })
                    .click();
                await page
                    .getByRole('alert')
                    .getByText(/incomplete album artist credits/u)
                    .waitFor({ timeout: 15_000 });
                await page
                    .getByRole('button', { name: 'Retry', exact: true })
                    .click();
                await page
                    .getByText('Discography complete')
                    .waitFor({ timeout: 45_000 });
                const albums = page.getByRole('list', { name: 'Discography' });
                const collaboration = albums
                    .getByRole('listitem')
                    .filter({ hasText: 'Earlier collaboration' });
                await collaboration.getByText('In Library').waitFor();
                await collaboration.getByText('On Wishlist').waitFor();
                await albums
                    .getByRole('listitem')
                    .filter({ hasText: 'Later' })
                    .filter({
                        has: page.getByRole('link', {
                            name: 'Later',
                            exact: true,
                        }),
                    })
                    .getByText('In Library')
                    .waitFor();
                await albums
                    .getByRole('listitem')
                    .filter({ hasText: 'Saved collaboration' })
                    .getByText('Saved-only')
                    .waitFor();
                const savedArtworkFrame = albums
                    .getByRole('listitem')
                    .filter({ hasText: 'Saved collaboration' })
                    .locator('.album-art');
                await savedArtworkFrame
                    .locator('img.album-art-image:not(.album-art-preload)')
                    .waitFor({ timeout: 5000 });
                assert.deepEqual(
                    await albums.locator('strong').allTextContents(),
                    [
                        'Another later',
                        'Later',
                        'Mixed releases',
                        'Earlier collaboration',
                        'Saved collaboration',
                        'Another unknown',
                        'Unknown',
                    ],
                );
                const discographySort = page.getByLabel('Sort discography');
                await discographySort.selectOption('year-asc');
                assert.deepEqual(
                    await albums.locator('strong').allTextContents(),
                    [
                        'Saved collaboration',
                        'Earlier collaboration',
                        'Another later',
                        'Later',
                        'Mixed releases',
                        'Another unknown',
                        'Unknown',
                    ],
                );
                await discographySort.selectOption('title');
                assert.deepEqual(
                    await albums.locator('strong').allTextContents(),
                    [
                        'Another later',
                        'Another unknown',
                        'Earlier collaboration',
                        'Later',
                        'Mixed releases',
                        'Saved collaboration',
                        'Unknown',
                    ],
                );
                await discographySort.selectOption('year-desc');
                const refreshOffsets: string[] = [];
                let continueRefresh = () => {};
                const refreshGate = new Promise<void>((resolve) => {
                    continueRefresh = resolve;
                });
                await page.route(
                    `**/api/artists/${artistId}/albums?offset=0`,
                    async (route) => {
                        refreshOffsets.push(
                            new URL(route.request().url()).searchParams.get(
                                'offset',
                            ) ?? '',
                        );
                        await refreshGate;
                        await route.continue();
                    },
                );
                await page
                    .getByRole('button', { name: 'Refresh discography' })
                    .click();
                await albums
                    .getByRole('listitem')
                    .filter({ hasText: 'Saved collaboration' })
                    .waitFor();
                assert.equal(
                    await albums
                        .getByRole('listitem')
                        .filter({ hasText: 'Saved collaboration' })
                        .getByText('Saved-only')
                        .count(),
                    0,
                );
                continueRefresh();
                await page.getByText('Discography complete').waitFor();
                await page.unroute(
                    `**/api/artists/${artistId}/albums?offset=0`,
                );
                assert.deepEqual(refreshOffsets, ['0']);
                assert.deepEqual(
                    artistDiscographyOffsets.slice(0, 4),
                    [0, 25, 25, 25],
                );
                assert.equal(
                    await page.getByText('Pseudo', { exact: true }).count(),
                    0,
                );
                assert.equal(
                    await page.getByText('Solo track', { exact: true }).count(),
                    0,
                );
                assert.equal(
                    await page.getByText('Single', { exact: true }).count(),
                    0,
                );
                assert.equal(
                    await collaboration
                        .getByRole('link', {
                            name: 'Thom Yorke',
                            exact: true,
                        })
                        .count(),
                    0,
                );
                assert.match(await collaboration.innerText(), /Thom Yorke/u);
                assert.equal(
                    await collaboration
                        .getByRole('link', {
                            name: 'Collaborator',
                            exact: true,
                        })
                        .getAttribute('href'),
                    `/artists/${albumId(91)}`,
                );
                const completedPageRequestCount =
                    artistDiscographyOffsets.length;
                await page.route('**/api/library/**', (route) =>
                    route.fulfill({ json: null }),
                );
                await page.route('**/api/wishlist/**', (route) =>
                    route.fulfill({ json: null }),
                );
                await page.route('**/api/albums/*/editions', (route) =>
                    route.fulfill({
                        json: { album: null, editions: [] },
                    }),
                );
                await page.setViewportSize({ width: 390, height: 300 });
                await albums
                    .getByRole('listitem')
                    .filter({ hasText: 'Earlier collaboration' })
                    .locator('.album-art')
                    .scrollIntoViewIfNeeded();
                const oldScroll = await page.evaluate(() => window.scrollY);
                const oldCardTop = await albums
                    .getByRole('listitem')
                    .filter({ hasText: 'Earlier collaboration' })
                    .locator('.album-art')
                    .evaluate((artwork) => artwork.getBoundingClientRect().top);
                await albums
                    .getByRole('listitem')
                    .filter({ hasText: 'Earlier collaboration' })
                    .locator('.album-art')
                    .click();
                await page
                    .getByRole('heading', { name: 'Earlier collaboration' })
                    .waitFor({ timeout: 15_000 });
                assert.equal(
                    await page
                        .getByRole('link', {
                            name: 'Collaborator',
                            exact: true,
                        })
                        .getAttribute('href'),
                    `/artists/${albumId(91)}`,
                );
                assert.equal(
                    await page
                        .getByRole('link', { name: 'Thom Yorke', exact: true })
                        .getAttribute('href'),
                    `/artists/${artistId}`,
                );
                await page.goBack();
                await page.waitForFunction(() =>
                    /\bcomplete\b/iu.test(
                        document.querySelector('[role="status"]')
                            ?.textContent ?? '',
                    ),
                );
                await page
                    .getByText('Checking saved album status...')
                    .waitFor({ state: 'hidden' });
                await page.waitForFunction((top) => {
                    const link = [...document.querySelectorAll('a')].find(
                        (element) =>
                            element.textContent === 'Earlier collaboration',
                    );
                    const art = link
                        ?.closest('.album-card')
                        ?.querySelector('.album-art');
                    return (
                        art &&
                        Math.abs(art.getBoundingClientRect().top - top) < 2
                    );
                }, oldCardTop);
                assert.equal(
                    artistDiscographyOffsets.length,
                    completedPageRequestCount,
                );
                await page
                    .getByRole('list', { name: 'Discography' })
                    .getByRole('link', { name: /Earlier collaboration/u })
                    .click();
                await page
                    .getByRole('heading', { name: 'Earlier collaboration' })
                    .waitFor();
                let releaseSaved = () => {};
                const savedRequests = new Promise<void>((resolve) => {
                    releaseSaved = resolve;
                });
                await page.route(
                    /\/api\/(library|wishlist)$/u,
                    async (route) => {
                        await savedRequests;
                        await route.continue();
                    },
                );
                await page.getByRole('link', { name: 'Back' }).click();
                await page.getByText('Discography complete').waitFor();
                await page
                    .getByText('Checking saved album status...')
                    .waitFor();
                releaseSaved();
                await page
                    .getByText('Checking saved album status...')
                    .waitFor({ state: 'hidden' });
                await page.waitForFunction((top) => {
                    const link = [...document.querySelectorAll('a')].find(
                        (element) =>
                            element.textContent === 'Earlier collaboration',
                    );
                    const art = link
                        ?.closest('.album-card')
                        ?.querySelector('.album-art');
                    return (
                        art &&
                        Math.abs(art.getBoundingClientRect().top - top) < 2
                    );
                }, oldCardTop);
                assert.equal(
                    artistDiscographyOffsets.length,
                    completedPageRequestCount,
                );
                await page.unroute(/\/api\/(library|wishlist)$/u);
                assert.deepEqual(
                    await page
                        .getByRole('list', { name: 'Discography' })
                        .locator('strong')
                        .allTextContents(),
                    [
                        'Another later',
                        'Later',
                        'Mixed releases',
                        'Earlier collaboration',
                        'Saved collaboration',
                        'Another unknown',
                        'Unknown',
                    ],
                );
                await page
                    .getByRole('list', { name: 'Discography' })
                    .getByRole('link', { name: /Earlier collaboration/u })
                    .click();
                await page
                    .getByRole('heading', { name: 'Earlier collaboration' })
                    .waitFor();
                let releaseAfterScroll = () => {};
                const pendingAfterScroll = new Promise<void>((resolve) => {
                    releaseAfterScroll = resolve;
                });
                await page.route(
                    /\/api\/(library|wishlist)$/u,
                    async (route) => {
                        await pendingAfterScroll;
                        await route.continue();
                    },
                );
                await page.getByRole('link', { name: 'Back' }).click();
                await page
                    .getByText('Checking saved album status...')
                    .waitFor();
                await page.waitForFunction(
                    (previous) => Math.abs(window.scrollY - previous) < 2,
                    oldScroll,
                );
                await page.mouse.move(350, 150);
                await page.mouse.wheel(0, 400);
                await page.waitForFunction(
                    (previous) => window.scrollY > previous + 100,
                    oldScroll,
                );
                releaseAfterScroll();
                await page
                    .getByText('Checking saved album status...')
                    .waitFor({ state: 'hidden' });
                await page.evaluate(
                    () =>
                        new Promise<void>((resolve) =>
                            requestAnimationFrame(() =>
                                requestAnimationFrame(() => resolve()),
                            ),
                        ),
                );
                assert.ok(
                    (await page.evaluate(() => window.scrollY)) >
                        oldScroll + 100,
                );
                await page.unroute(/\/api\/(library|wishlist)$/u);
                await page.getByRole('link', { name: 'Back' }).click();
                await page.waitForURL(`${base}/search`);
                let cachedReturnFetches = 0;
                await page.route('**/api/artists/*/albums?*', (route) => {
                    cachedReturnFetches += 1;
                    return route.fulfill({
                        status: 503,
                        json: {
                            error: 'Catalog unavailable. Please retry.',
                        },
                    });
                });
                await page.goBack();
                await page.waitForFunction(() =>
                    /\bcomplete\b/iu.test(
                        document.querySelector('[role="status"]')
                            ?.textContent ?? '',
                    ),
                );
                await page.getByText('Saved-only').waitFor();
                assert.equal(cachedReturnFetches, 0);
                assert.equal(
                    artistDiscographyOffsets.length,
                    completedPageRequestCount,
                );
                await page.unroute('**/api/artists/*/albums?*');
                let releaseEligibility = () => {};
                const eligibilityGate = new Promise<void>((resolve) => {
                    releaseEligibility = resolve;
                });
                await page.route(
                    '**/api/artists/*/eligibility',
                    async (route) => {
                        await eligibilityGate;
                        await route.fulfill({
                            status: 500,
                            json: {
                                error: 'Eligibility unavailable. Please retry.',
                            },
                        });
                    },
                );
                await page.route('**/api/artists/*/albums?*', (route) =>
                    route.fulfill({
                        json: {
                            albums: [],
                            ineligibleIds: [],
                            eligibleIds: [],
                            pseudoOnlyIds: [],
                            nextOffset: null,
                            total: 0,
                        },
                    }),
                );
                await page.goto(`${base}/artists/${artistId}`);
                await page
                    .getByRole('heading', { name: 'Thom Yorke' })
                    .waitFor();
                await page
                    .getByRole('button', {
                        name: 'Artist actions for Thom Yorke',
                    })
                    .click();
                const artistMenu = page.getByRole('menu');
                const artistSource = artistMenu.getByRole('menuitem', {
                    name: 'View Artist in MusicBrainz',
                });
                assert.equal(
                    await artistSource.getAttribute('href'),
                    `https://musicbrainz.org/artist/${artistId}`,
                );
                assert.equal(
                    await artistSource.getAttribute('target'),
                    '_blank',
                );
                await artistMenu
                    .getByRole('menuitem', { name: 'View metadata' })
                    .click();
                const artistMetadata = page.getByRole('dialog', {
                    name: 'Artist metadata',
                });
                await artistMetadata.getByText('Thom Yorke').waitFor();
                assert.equal(
                    await artistMetadata.getByText('MusicBrainz').count(),
                    1,
                );
                await page.keyboard.press('Escape');
                await artistMetadata.waitFor({ state: 'hidden' });
                assert.equal(
                    await page
                        .getByRole('button', {
                            name: 'Artist actions for Thom Yorke',
                        })
                        .evaluate(
                            (element) => element === document.activeElement,
                        ),
                    true,
                );
                await page
                    .getByRole('button', {
                        name: 'Artist actions for Thom Yorke',
                    })
                    .click();
                await artistMenu.waitFor({ state: 'visible' });
                await page.keyboard.press('Escape');
                await artistMenu.waitFor({ state: 'hidden' });
                await page
                    .getByText(
                        'Catalog complete. Checking saved album eligibility...',
                    )
                    .waitFor();
                releaseEligibility();
                await page
                    .getByText('Eligibility unavailable. Please retry.')
                    .waitFor();
                await page.getByText('Saved collaboration').waitFor();
                await page
                    .getByText(
                        'Catalog complete. Saved album eligibility could not be verified.',
                    )
                    .waitFor();
                assert.equal(await page.getByText('Saved-only').count(), 0);
                await page.unroute('**/api/artists/*/eligibility');
                await page.unroute('**/api/artists/*/albums?*');
                await page.goto(`${base}/artists/${albumId(92)}`);
                await page
                    .getByText('Namesake album')
                    .waitFor({ timeout: 15_000 });
                await page
                    .getByRole('listitem')
                    .filter({ hasText: 'Namesake album' })
                    .getByText('Saved-only')
                    .waitFor();
                assert.equal(
                    await page.getByText('Saved collaboration').count(),
                    0,
                );
                assert.equal(
                    await page.locator('section').getByRole('alert').count(),
                    0,
                );
                await page.goto(`${base}/search`);
                await page.getByLabel('Artist or album').fill('collaboration');
                await page.getByLabel('Artist or album').press('Enter');
                const results = page.getByRole('list', {
                    name: 'Album results',
                });
                await results
                    .getByRole('link', { name: 'Collaborator', exact: true })
                    .waitFor({ timeout: 15_000 });
                assert.equal(
                    await results
                        .getByRole('link', {
                            name: 'Collaborator',
                            exact: true,
                        })
                        .getAttribute('href'),
                    `/artists/${albumId(91)}`,
                );
                assert.equal(
                    await results
                        .getByRole('link', { name: 'Thom Yorke', exact: true })
                        .getAttribute('href'),
                    `/artists/${artistId}`,
                );
                await results
                    .getByRole('link', { name: 'Collaborator', exact: true })
                    .click();
                await page.waitForURL(`**/artists/${albumId(91)}`);
                await page.goto(`${base}/search`);
                await page.getByLabel('Artist or album').fill('collaboration');
                await page.getByLabel('Artist or album').press('Enter');
                await results
                    .getByRole('link', { name: 'Collaborator', exact: true })
                    .waitFor({ timeout: 15_000 });
                assert.ok(
                    catalogRequests.every((request) =>
                        request.agent?.includes('Discfolio/0.1.0'),
                    ),
                );
                assert.ok(!releaseEligibilityRequests.includes(albumId(1)));
                assert.ok(!releaseEligibilityRequests.includes(albumId(5)));
                assert.ok(!releaseEligibilityRequests.includes(albumId(7)));
                assert.ok(releaseEligibilityRequests.includes(albumId(2)));
                assert.ok(releaseEligibilityRequests.includes(albumId(8)));
                const completedBatchOffsets =
                    artistReleaseBatchOffsets.at(-1) === 0
                        ? artistReleaseBatchOffsets.slice(0, -1)
                        : artistReleaseBatchOffsets;
                assert.ok(completedBatchOffsets.length >= 2);
                assert.equal(completedBatchOffsets.length % 2, 0);
                for (
                    let index = 0;
                    index < completedBatchOffsets.length;
                    index += 2
                )
                    assert.deepEqual(
                        completedBatchOffsets.slice(index, index + 2),
                        [0, 3],
                    );
                for (let index = 1; index < catalogRequests.length; index++)
                    assert.ok(
                        catalogRequests[index]!.at -
                            catalogRequests[index - 1]!.at >=
                            950,
                        JSON.stringify(
                            catalogRequests.slice(index - 1, index + 1),
                        ),
                    );
                const cachedSavedArtwork = await page.request.get(
                    `${base}/api/albums/${albumId(10)}/artwork`,
                );
                assert.equal(cachedSavedArtwork.status(), 200);
                const cachedEditionArtwork = await page.request.get(
                    `${base}/api/albums/${albumId(10)}/artwork?edition=standard`,
                );
                assert.equal(cachedEditionArtwork.status(), 200);
                const resume = await browser.newPage();
                let failResumePage = true;
                let resumePageRequests = 0;
                await resume.route(
                    new RegExp(`/api/artists/${artistId}/albums\\?offset=25$`),
                    async (route) => {
                        resumePageRequests += 1;
                        if (failResumePage) {
                            await route.fulfill({
                                status: 503,
                                json: { error: 'Injected page failure.' },
                            });
                        } else {
                            await route.continue();
                        }
                    },
                );
                try {
                    await resume.goto(`${base}/artists/${artistId}`);
                    await resume
                        .getByRole('alert')
                        .getByText('Injected page failure.')
                        .waitFor();
                    await resume
                        .getByRole('link', { name: 'Back to search' })
                        .click();
                    await resume.waitForURL(`${base}/search`);
                    const requestsBeforeReturn = resumePageRequests;
                    failResumePage = false;
                    await resume.goBack();
                    await resume.waitForURL(`${base}/artists/${artistId}`);
                    await resume
                        .getByText('Discography complete')
                        .waitFor({ timeout: 45_000 });
                    assert.ok(resumePageRequests > requestsBeforeReturn);
                } finally {
                    await resume.close();
                }
                catalogOffline = true;
                const offline = await browser.newPage();
                try {
                    await offline.route('**/api/library', (route) =>
                        route.fulfill({
                            status: 500,
                            json: { error: 'Library unavailable.' },
                        }),
                    );
                    await offline.goto(`${base}/artists/${artistId}`);
                    await offline
                        .getByRole('heading', { name: 'Thom Yorke' })
                        .waitFor();
                    await offline
                        .getByRole('button', {
                            name: 'Artist actions for Thom Yorke',
                        })
                        .click();
                    await offline
                        .getByRole('menuitem', { name: 'View metadata' })
                        .click();
                    const offlineMetadata = offline.getByRole('dialog', {
                        name: 'Artist metadata',
                    });
                    await offlineMetadata
                        .getByText('Unknown', { exact: true })
                        .waitFor();
                    await offline.keyboard.press('Escape');
                    await offlineMetadata.waitFor({ state: 'hidden' });
                    await offline
                        .getByRole('alert')
                        .getByText(/HTTP 500/u)
                        .waitFor();
                    assert.equal(
                        await offline
                            .getByText('Pseudo', { exact: true })
                            .count(),
                        0,
                    );
                    assert.match(
                        await offline.getByRole('status').innerText(),
                        /incomplete/iu,
                    );
                    const row = offline
                        .getByRole('listitem')
                        .filter({ hasText: 'Saved collaboration' });
                    await row.getByText('On Wishlist').waitFor();
                    await row
                        .locator('img.album-art-image:not(.album-art-preload)')
                        .waitFor();
                    await offline.getByText('Library unavailable.').waitFor();
                    assert.equal(
                        await offline.getByText('In Library').count(),
                        0,
                    );
                    await offline.unroute('**/api/library');
                    await offline
                        .getByRole('button', { name: 'Retry saved albums' })
                        .click();
                    await offline.getByText('In Library').waitFor();
                    assert.equal(await row.getByText('Saved-only').count(), 0);
                    assert.equal(
                        await offline.getByText('Namesake album').count(),
                        0,
                    );
                    await row
                        .getByRole('link', { name: 'Saved collaboration' })
                        .click();
                    await offline
                        .getByRole('heading', { name: 'Saved collaboration' })
                        .waitFor();
                    await offline.route('**/api/wishlist', (route) =>
                        route.fulfill({
                            status: 500,
                            json: { error: 'Wishlist unavailable.' },
                        }),
                    );
                    await offline.goBack();
                    await offline
                        .getByRole('heading', { name: 'Thom Yorke' })
                        .waitFor();
                    await offline.getByText('Wishlist unavailable.').waitFor();
                    const cachedSaved = offline
                        .getByRole('list', { name: 'Discography' })
                        .getByRole('listitem')
                        .filter({ hasText: 'Saved collaboration' });
                    await cachedSaved.getByText('On Wishlist').waitFor();
                    await offline.unroute('**/api/wishlist');
                    await offline.route('**/api/library', (route) =>
                        route.fulfill({
                            status: 500,
                            json: { error: 'Library unavailable.' },
                        }),
                    );
                    await offline
                        .getByRole('link', { name: 'Saved collaboration' })
                        .click();
                    await offline
                        .getByRole('heading', { name: 'Saved collaboration' })
                        .waitFor();
                    await offline.route('**/api/wishlist', (route) =>
                        route.fulfill({
                            status: 500,
                            json: { error: 'Wishlist unavailable.' },
                        }),
                    );
                    await offline.goBack();
                    await offline
                        .getByRole('heading', { name: 'Thom Yorke' })
                        .waitFor();
                    await offline.getByText('Library unavailable.').waitFor();
                    await offline.getByText('Wishlist unavailable.').waitFor();
                    const retainedSaved = offline
                        .getByRole('listitem')
                        .filter({ hasText: 'Saved collaboration' });
                    await retainedSaved.getByText('On Wishlist').waitFor();
                    await offline.setViewportSize({ width: 768, height: 900 });
                    assert.equal(
                        await offline.evaluate(
                            () =>
                                document.documentElement.scrollWidth <=
                                window.innerWidth,
                        ),
                        true,
                    );
                } finally {
                    await offline.close();
                }
            } finally {
                await browser.close();
            }
        } finally {
            if (child && child.exitCode === null) {
                const exited = once(child, 'exit');
                child.kill();
                await exited;
            }
            await new Promise<void>((done, reject) =>
                catalog.close((error) => (error ? reject(error) : done())),
            );
            await rm(directory, { recursive: true, force: true });
        }
    },
);
