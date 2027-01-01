import assert from 'node:assert/strict';
import { spawn, type ChildProcess } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import { chromium, type Locator, type Page, type Route } from 'playwright';
import { MikroORM } from '@mikro-orm/sqlite';
import { albumHref, artistHref } from '@/app/detail-navigation';
import { createDatabaseConfig, getDatabasePath } from '@/db/config';
import { Migration001CreateSchema } from '@migrations/001-create-schema';
import { assertFilterRow } from './support/filter-row.ts';
import { fitsWindow } from './support/fits-window.ts';
import { nextFrames } from './support/next-frames.ts';
import { requestDelay } from './support/request-delay.ts';
import { transitionDone } from './support/transition-done.ts';
import { heldRequests } from './support/held-requests.ts';
import { waitForServer } from './support/wait-for-server.ts';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const artistId = '00000000-0000-4000-8000-000000000090';
const pixel = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/l3sAAAAASUVORK5CYII=',
    'base64',
);
const albumId = (number: number) =>
    `00000000-0000-4000-8000-${String(number).padStart(12, '0')}`;
/** The path of the page a link opens, without its way back. */
const pathOf = async (link: Locator) =>
    new URL((await link.getAttribute('href'))!, 'http://localhost').pathname;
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
async function openArtistMenu(page: Page, name: string) {
    await page
        .getByRole('button', { name: `Artist actions for ${name}` })
        .click();
}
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
        let child: ChildProcess | undefined;
        let logs = '';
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
                        // As MusicBrainz says that there are no links.
                        relations: [],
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
                url.searchParams.get('inc')?.includes('recordings')
            ) {
                // Release discovery on an Album page, not an eligibility check.
                response.end(
                    JSON.stringify({ 'release-count': 0, releases: [] }),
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
            const orm = await MikroORM.init({
                ...createDatabaseConfig(join(directory, 'config')),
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
            } finally {
                await orm.close();
            }
            child = spawn(
                process.execPath,
                [join(root, 'scripts', 'browser-test-server.mjs')],
                {
                    windowsHide: true,
                    cwd: root,
                    env: {
                        ...process.env,
                        PORT: String(port),
                        DISCFOLIO_CONFIG_DIR: join(directory, 'config'),
                        DISCFOLIO_MUSICBRAINZ_URL: `http://127.0.0.1:${address.port}/ws/2/`,
                        DISCFOLIO_ARTWORK_URL: `http://127.0.0.1:${address.port}/artwork/`,
                        NEXT_TELEMETRY_DISABLED: '1',
                    },
                    stdio: ['ignore', 'pipe', 'pipe'],
                },
            );
            for (const stream of [child.stdout, child.stderr])
                stream?.on('data', (data: Buffer) => {
                    logs += data.toString();
                });
            const base = `http://127.0.0.1:${port}`;
            await waitForServer(base, child, { logs: () => logs });
            const browser = await chromium.launch();
            try {
                const page = await browser.newPage();
                let artistImageGate = Promise.resolve();
                await page.route('**/api/artists/*/image', async (route) => {
                    await artistImageGate;
                    await route.fulfill({
                        contentType: 'image/png',
                        headers: {
                            'X-Artist-Image-Credit': encodeURIComponent(
                                JSON.stringify({
                                    credit: 'Portrait photographer',
                                    license: 'CC BY 4.0',
                                    licenseUrl:
                                        'https://creativecommons.org/licenses/by/4.0/',
                                    sourceUrl:
                                        'https://commons.wikimedia.org/wiki/File:Portrait.png',
                                }),
                            ),
                        },
                        body: pixel,
                    });
                });
                // Saving to the Unknown edition: these Albums have no
                // Releases yet, so no Edition was derived.
                const save = async (
                    number: number,
                    list: 'library' | 'wishlist',
                    formats: string[],
                ) => {
                    const album = await (
                        await page.request.get(
                            `${base}/api/albums/${albumId(number)}`,
                        )
                    ).json();
                    const selections = `${base}/api/albums/${albumId(number)}/selections`;
                    const { editions, entries } = (await (
                        await page.request.get(selections)
                    ).json()) as {
                        editions: { id: string; kind: string }[];
                        entries: { id: string }[];
                    };
                    const unknown = editions.find(
                        ({ kind }) => kind === 'unknown',
                    );
                    const response =
                        list === 'library'
                            ? await page.request.put(selections, {
                                  data: {
                                      list,
                                      madeFrom: {
                                          editions: editions.map(
                                              ({ id, kind }) => ({ id, kind }),
                                          ),
                                          entryIds: entries.map(({ id }) => id),
                                      },
                                      album,
                                      selections: [
                                          { editionId: null, formats },
                                      ],
                                  },
                              })
                            : await page.request.put(
                                  `${base}/api/albums/${albumId(number)}/wish`,
                                  {
                                      data: {
                                          target: {
                                              type: 'edition',
                                              editionId: unknown?.id ?? null,
                                              kind: 'unknown',
                                          },
                                          formats,
                                          album,
                                      },
                                  },
                              );
                    assert.equal(response.status(), 200, await response.text());
                };
                await save(5, 'library', ['cd']);
                await save(5, 'wishlist', []);
                for (const number of [10, 11])
                    await save(number, 'wishlist', []);
                await save(2, 'wishlist', []);
                await save(1, 'library', ['vinyl']);
                await save(3, 'wishlist', []);
                await page.setViewportSize({ width: 390, height: 844 });
                await page.goto(`${base}/search`);
                const longName = 'UnbrokenArtistName'.repeat(20);
                const checkReflow = async (view: string) => {
                    // 640 CSS pixels is the effective width at 200% zoom on a 1280px screen.
                    for (const width of [320, 640, 768, 1280]) {
                        await page.setViewportSize({ width, height: 900 });
                        assert.equal(
                            await fitsWindow(page),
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
                await albumResults
                    .getByRole('img', { name: 'Album cover missing' })
                    .waitFor();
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
                // The same search also replaces the long Album. Its card leaves
                // with an animation at the size it had before a new window
                // width, so the page is too wide until the card is gone.
                await albumLink.waitFor({ state: 'detached' });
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
                    .getByRole('img', { name: 'Album cover missing' })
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
                    albumHref(
                        albumId(94),
                        artistHref(albumId(93), '/search?q=long'),
                    ),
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
                assert.equal(await fitsWindow(page), true);
                await page.evaluate(() => {
                    document.body.style.zoom = '';
                });
                let fault = true;
                const staleSearch = Promise.withResolvers<void>();
                const staleRelease = Promise.withResolvers<void>();
                const staleAnswered = Promise.withResolvers<void>();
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
                        staleSearch.resolve();
                        await staleRelease.promise;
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
                        staleAnswered.resolve();
                    } else if (query === 'debounce') {
                        await route.fulfill({
                            json: { artists: [], nextOffset: null },
                        });
                    } else await route.continue();
                });
                const debounced = await requestDelay(
                    page,
                    'input',
                    '/api/artists/search?q=debounce',
                    () => page.getByLabel('Artist or album').fill('debounce'),
                );
                assert.ok(debounced >= 950, `searched after ${debounced} ms`);
                await page.getByText('No artists found').waitFor();
                await page.getByLabel('Artist or album').fill('fault');
                await page.getByLabel('Artist or album').press('Enter');
                await page
                    .getByText('Search unavailable. Please retry.')
                    .waitFor();
                await page
                    .getByRole('button', { name: 'Retry artist search' })
                    .click();
                await page.getByText('No artists found').waitFor();
                await page.getByLabel('Artist or album').fill('stale');
                await page.getByLabel('Artist or album').press('Enter');
                await staleSearch.promise;
                await page.getByLabel('Artist or album').fill('radio');
                await page.getByLabel('Artist or album').press('Enter');
                await page
                    .getByRole('link', {
                        name: /Thom Yorke.*Radiohead singer/u,
                    })
                    .waitFor({ timeout: 15_000 });
                staleRelease.resolve();
                await staleAnswered.promise;
                await nextFrames(page);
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
                // The fields are below each other on a phone.
                await page.setViewportSize({ width: 1280, height: 844 });
                await assertFilterRow(page, {
                    label: 'Filter discography',
                    placeholder: 'Title or artist',
                });
                await page.setViewportSize({ width: 390, height: 844 });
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
                const discographySort = page.getByLabel('Sort by');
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
                    `**/api/artists/${artistId}/albums?offset=0&*`,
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
                await openArtistMenu(page, 'Thom Yorke');
                await page
                    .getByRole('menuitem', { name: 'Refresh discography' })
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
                    `**/api/artists/${artistId}/albums?offset=0&*`,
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
                // Only an Album by several Artists names them, all of them.
                assert.match(
                    await collaboration.innerText(),
                    /Collaborator & Thom Yorke · 1999/u,
                );
                const cardText = (title: string) =>
                    albums
                        .getByRole('listitem')
                        .filter({
                            has: page.getByRole('link', {
                                name: title,
                                exact: true,
                            }),
                        })
                        .innerText();
                assert.match(
                    await cardText('Later'),
                    /^Later\s+2005\s+In Library$/u,
                );
                assert.equal(await cardText('Unknown'), 'Unknown');
                assert.equal(
                    await pathOf(
                        collaboration.getByRole('link', {
                            name: 'Collaborator',
                            exact: true,
                        }),
                    ),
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
                const openCard = async () => {
                    await transitionDone(page);
                    await albums
                        .getByRole('listitem')
                        .filter({ hasText: 'Earlier collaboration' })
                        .locator('.album-art')
                        .click();
                };
                await openCard();
                await page
                    .getByRole('heading', { name: 'Earlier collaboration' })
                    .waitFor({ timeout: 15_000 });
                assert.equal(
                    await pathOf(
                        page.getByRole('link', {
                            name: 'Collaborator',
                            exact: true,
                        }),
                    ),
                    `/artists/${albumId(91)}`,
                );
                assert.equal(
                    await pathOf(
                        page.getByRole('link', {
                            name: 'Thom Yorke',
                            exact: true,
                        }),
                    ),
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
                /** Waits until the opened card is where it was before leaving. */
                const cardIsBack = () =>
                    page.waitForFunction((top) => {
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
                await cardIsBack();
                assert.equal(
                    artistDiscographyOffsets.length,
                    completedPageRequestCount,
                );
                // Click the artwork, which is in view at the restored position.
                // Clicking the card's link scrolls its centre, below the
                // viewport, into view first, so the page would remember a
                // different position.
                await openCard();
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
                // The Artist image arrives last, after saved album status, so
                // the restored position must survive a late layout shift.
                let releaseArtistImage = () => {};
                artistImageGate = new Promise<void>((resolve) => {
                    releaseArtistImage = resolve;
                });
                await page.getByRole('link', { name: 'Back' }).click();
                await page.getByText('Discography complete').waitFor();
                await page
                    .getByText('Checking saved album status...')
                    .waitFor();
                releaseSaved();
                await page
                    .getByText('Checking saved album status...')
                    .waitFor({ state: 'hidden' });
                // The restore that follows saved album status comes first.
                await cardIsBack();
                releaseArtistImage();
                await page.locator('.artist-portrait').waitFor();
                await cardIsBack();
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
                // The artwork again: the link's click would scroll first.
                await openCard();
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
                await page.waitForURL(`${base}/search?*`);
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
                    await pathOf(
                        results.getByRole('link', {
                            name: 'Collaborator',
                            exact: true,
                        }),
                    ),
                    `/artists/${albumId(91)}`,
                );
                assert.equal(
                    await pathOf(
                        results.getByRole('link', {
                            name: 'Thom Yorke',
                            exact: true,
                        }),
                    ),
                    `/artists/${artistId}`,
                );
                await results
                    .getByRole('link', { name: 'Collaborator', exact: true })
                    .click();
                await page.waitForURL(`**/artists/${albumId(91)}?*`);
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
                // The stored discography needs no MusicBrainz, also when it is
                // down.
                catalogOffline = true;
                const requestsWhenStored = catalogRequests.length;
                const reopened = await browser.newPage();
                try {
                    await reopened.route('**/api/artists/*/image', (route) =>
                        route.fulfill({ status: 404 }),
                    );
                    const answered = reopened.waitForResponse(
                        `${base}/api/artists/${artistId}`,
                    );
                    await reopened.goto(`${base}/artists/${artistId}`);
                    // Nor is there a description to ask for.
                    assert.match(
                        await (await answered).text(),
                        /"descriptionDue":false/u,
                    );
                    await reopened
                        .getByRole('heading', { name: 'Thom Yorke' })
                        .waitFor();
                    await reopened.getByText('Discography complete.').waitFor();
                    await reopened
                        .getByRole('listitem')
                        .filter({ hasText: 'Saved collaboration' })
                        .getByText('Saved-only')
                        .waitFor();
                    assert.deepEqual(
                        await reopened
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
                    assert.deepEqual(
                        catalogRequests
                            .slice(requestsWhenStored)
                            .map(({ path }) => path),
                        [],
                    );
                } finally {
                    await reopened.close();
                }
                catalogOffline = false;
                const forgetStored = () => {
                    const database = new DatabaseSync(
                        getDatabasePath(join(directory, 'config')),
                        // The app may be writing just now.
                        { timeout: 5000 },
                    );
                    try {
                        database.exec('delete from artist_discographies');
                    } finally {
                        database.close();
                    }
                };
                forgetStored();
                const resume = await browser.newPage();
                let failResumePage = true;
                let resumePageRequests = 0;
                await resume.route(
                    new RegExp(`/api/artists/${artistId}/albums\\?offset=25&`),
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
                    await resume.getByRole('link', { name: 'Back' }).click();
                    await resume.waitForURL(`${base}/`);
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
                forgetStored();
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
                    // The portrait's loading status may also be there.
                    await offline
                        .getByRole('status')
                        .filter({ hasText: /incomplete/iu })
                        .waitFor();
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
                    assert.equal(await fitsWindow(offline), true);
                } finally {
                    await offline.close();
                }
                const loading = await browser.newPage();
                try {
                    // The discography shows skeleton cards while held
                    // responses load, announcing its
                    // progress without showing loading text.
                    const loadingArtistId = albumId(95);
                    const pages = heldRequests();
                    const loadingAlbum = (number: number) => ({
                        id: albumId(number),
                        title: `Loading album ${number}`,
                        artist: 'Loading artist',
                        year: '2001',
                        credits: [
                            {
                                id: loadingArtistId,
                                name: 'Loading artist',
                                joinPhrase: '',
                            },
                        ],
                    });
                    let failNextPage = false;
                    await loading.route('**/api/artists/*/image', (route) =>
                        route.fulfill({ status: 404 }),
                    );
                    await loading.route('**/api/albums/*/artwork?*', (route) =>
                        route.fulfill({ status: 404 }),
                    );
                    await loading.route(
                        `**/api/artists/${loadingArtistId}*`,
                        (route) =>
                            route.fulfill({
                                json: {
                                    id: loadingArtistId,
                                    name: 'Loading artist',
                                    disambiguation: null,
                                    type: 'Person',
                                    country: null,
                                },
                            }),
                    );
                    await loading.route(
                        `**/api/artists/${loadingArtistId}/eligibility`,
                        (route) =>
                            route.fulfill({
                                json: { ineligibleIds: [], eligibleIds: [] },
                            }),
                    );
                    await loading.route(
                        `**/api/artists/${loadingArtistId}/albums?*`,
                        async (route) => {
                            const offset = Number(
                                new URL(route.request().url()).searchParams.get(
                                    'offset',
                                ),
                            );
                            await pages.hold();
                            if (failNextPage) {
                                failNextPage = false;
                                await route.fulfill({
                                    status: 503,
                                    json: {
                                        error: 'Catalog unavailable. Please retry.',
                                    },
                                });
                                return;
                            }
                            await route.fulfill({
                                json: {
                                    albums: [loadingAlbum(96 + offset)],
                                    ineligibleIds: [],
                                    nextOffset: offset === 0 ? 1 : null,
                                    total: 2,
                                },
                            });
                        },
                    );
                    let releaseSaved = () => {};
                    const savedGate = new Promise<void>((resolve) => {
                        releaseSaved = resolve;
                    });
                    await loading.route(
                        /\/api\/(library|wishlist)$/u,
                        async (route) => {
                            await savedGate;
                            await route.continue();
                        },
                    );
                    const visuallyHidden = (text: string) =>
                        loading
                            .getByText(text, { exact: true })
                            .evaluate((element) => {
                                const box = element.getBoundingClientRect();
                                return box.width <= 1 && box.height <= 1;
                            });
                    const discography = loading.getByRole('list', {
                        name: 'Discography',
                    });
                    const skeletonCards = loading.locator(
                        '[data-slot="browse-card-skeletons"] li',
                    );
                    const card = (number: number) =>
                        discography
                            .getByRole('listitem')
                            .filter({ hasText: `Loading album ${number}` });

                    await loading.setViewportSize({ width: 1280, height: 900 });
                    await loading.goto(`${base}/artists/${loadingArtistId}`);
                    // The first page and saved album status are held.
                    await pages.held();
                    assert.equal(
                        await discography.getAttribute('aria-busy'),
                        'true',
                    );
                    await skeletonCards.first().waitFor();
                    assert.equal(
                        await visuallyHidden(
                            'Discography incomplete. Loading catalog...',
                        ),
                        true,
                    );
                    assert.equal(
                        await visuallyHidden('Checking saved album status...'),
                        true,
                    );
                    pages.releaseNext();
                    await card(96).waitFor();
                    await pages.held();
                    assert.equal(
                        await visuallyHidden(
                            'Discography incomplete. Loaded 1 of 2 catalog entries.',
                        ),
                        true,
                    );
                    await skeletonCards.first().waitFor();
                    // Nothing stands in for its saved status, which is still
                    // being checked. The cover loads on its own timing, so its
                    // Skeleton is left out.
                    const statusSkeletons = card(96).locator(
                        ':not([data-slot="album-artwork"]) > [data-slot="skeleton"]',
                    );
                    assert.equal(await statusSkeletons.count(), 0);
                    releaseSaved();
                    await loading
                        .getByText('Checking saved album status...')
                        .waitFor({ state: 'detached' });
                    assert.equal(await statusSkeletons.count(), 0);
                    // The second page fails: the skeleton cards give way to
                    // the error and its Retry.
                    failNextPage = true;
                    pages.releaseAll();
                    await loading
                        .getByText('Catalog unavailable. Please retry.')
                        .waitFor();
                    assert.equal(await skeletonCards.count(), 0);
                    assert.notEqual(
                        await discography.getAttribute('aria-busy'),
                        'true',
                    );
                    await loading
                        .getByRole('button', { name: 'Retry' })
                        .click();
                    await pages.held();
                    await skeletonCards.first().waitFor();
                    pages.releaseAll();
                    await card(97).waitFor();
                    await loading.getByText('Discography complete.').waitFor();
                    // A complete discography is announced but shows no line.
                    assert.equal(
                        await visuallyHidden('Discography complete.'),
                        true,
                    );
                    const status = loading
                        .getByRole('status')
                        .filter({ hasText: 'Discography complete.' });
                    assert.equal((await status.boundingBox())?.height ?? 0, 0);
                    assert.notEqual(
                        await discography.getAttribute('aria-busy'),
                        'true',
                    );
                    assert.equal(await skeletonCards.count(), 0);
                    assert.equal(
                        await loading
                            .getByText('Checking saved album status...')
                            .count(),
                        0,
                    );

                    // The menu refreshes the discography, showing its
                    // progress on the page and a Spinner in its item.
                    const refreshItem = loading.getByRole('menuitem', {
                        name: 'Refresh discography',
                    });
                    const startRefresh = async () => {
                        await openArtistMenu(loading, 'Loading artist');
                        await refreshItem.click();
                        await refreshItem.waitFor({ state: 'hidden' });
                        await pages.held();
                    };
                    assert.equal(
                        await loading
                            .getByRole('button', {
                                name: 'Refresh discography',
                            })
                            .count(),
                        0,
                    );
                    await startRefresh();
                    assert.equal(
                        await visuallyHidden('Refreshing discography...'),
                        false,
                    );
                    await card(97).waitFor();
                    await openArtistMenu(loading, 'Loading artist');
                    assert.equal(
                        await refreshItem.getAttribute('aria-disabled'),
                        'true',
                    );
                    await refreshItem
                        .locator('[data-slot="spinner"]')
                        .waitFor();
                    await loading.keyboard.press('Escape');
                    await refreshItem.waitFor({ state: 'hidden' });
                    pages.releaseNext();
                    await loading
                        .getByText(
                            'Refreshing discography: 1 of 2 catalog entries loaded...',
                        )
                        .waitFor();
                    await pages.held();
                    pages.releaseAll();
                    await loading.getByText('Discography refreshed.').waitFor();
                    await loading.getByText('Discography complete.').waitFor();
                    assert.equal(await discography.locator('li').count(), 2);

                    // A failed refresh keeps the Albums and the error beside
                    // them, and the menu can start it again.
                    failNextPage = true;
                    await startRefresh();
                    pages.releaseAll();
                    await loading
                        .getByText('Discography refresh failed.')
                        .waitFor();
                    await loading
                        .getByRole('alert')
                        .getByText('Catalog unavailable. Please retry.')
                        .waitFor();
                    assert.equal(
                        await loading
                            .getByText(/^Refreshing discography/u)
                            .count(),
                        0,
                    );
                    const failedStatus =
                        'Discography incomplete. The last request failed.';
                    assert.equal(
                        await loading
                            .getByRole('status')
                            .filter({ hasText: failedStatus })
                            .textContent(),
                        failedStatus,
                    );
                    await card(96).waitFor();
                    await card(97).waitFor();

                    // Retry goes on with the refresh, and reports like it.
                    const dismiss = loading.getByRole('button', {
                        name: 'Dismiss notification',
                    });
                    while ((await dismiss.count()) > 0)
                        await dismiss.first().click();
                    await loading
                        .getByRole('button', { name: 'Retry', exact: true })
                        .click();
                    await pages.held();
                    await loading
                        .getByText('Refreshing discography...', {
                            exact: true,
                        })
                        .waitFor({ timeout: 5000 });
                    pages.releaseNext();
                    await loading
                        .getByText(
                            'Refreshing discography: 1 of 2 catalog entries loaded...',
                        )
                        .waitFor();
                    await pages.held();
                    pages.releaseAll();
                    await loading.getByText('Discography refreshed.').waitFor();
                    await loading.getByText('Discography complete.').waitFor();

                    failNextPage = true;
                    await startRefresh();
                    pages.releaseAll();
                    await loading
                        .getByText('Catalog unavailable. Please retry.')
                        .waitFor();
                    await startRefresh();
                    assert.equal(
                        await loading
                            .getByText('Catalog unavailable. Please retry.')
                            .count(),
                        0,
                    );
                    pages.releaseNext();
                    await loading
                        .getByText(
                            'Refreshing discography: 1 of 2 catalog entries loaded...',
                        )
                        .waitFor();
                    await pages.held();
                    pages.releaseAll();
                    await loading.getByText('Discography complete.').waitFor();

                    // A late eligibility check makes no room for a line that
                    // will not come.
                    const eligibility = heldRequests();
                    await loading.route(
                        `**/api/artists/${loadingArtistId}/eligibility`,
                        async (route) => {
                            await eligibility.hold();
                            await route.fulfill({
                                json: { ineligibleIds: [], eligibleIds: [] },
                            });
                        },
                    );
                    await startRefresh();
                    pages.releaseNext();
                    await pages.held();
                    pages.releaseAll();
                    const checking =
                        'Catalog complete. Checking saved album eligibility...';
                    await loading.getByText(checking).waitFor();
                    assert.equal(await visuallyHidden(checking), true);
                    assert.equal(
                        await loading
                            .getByRole('status')
                            .filter({ hasText: checking })
                            .locator('[data-slot="skeleton"]')
                            .count(),
                        0,
                    );
                    eligibility.releaseAll();
                    await loading.getByText('Discography complete.').waitFor();
                } finally {
                    await loading.close();
                }
                const unreadable = await browser.newPage();
                try {
                    // A discography whose first page lost an Album is loaded,
                    // but not complete, so a saved Album may be the lost one.
                    const unreadableArtistId = albumId(99);
                    let incomplete = true;
                    const unreadableAlbum = (number: number) => ({
                        id: albumId(number),
                        title: `Readable album ${number}`,
                        artist: 'Unreadable artist',
                        year: '2020',
                        credits: [
                            {
                                id: unreadableArtistId,
                                name: 'Unreadable artist',
                                joinPhrase: '',
                            },
                        ],
                    });
                    await unreadable.route(
                        `**/api/artists/${unreadableArtistId}*`,
                        (route) =>
                            route.fulfill({
                                json: {
                                    id: unreadableArtistId,
                                    name: 'Unreadable artist',
                                    disambiguation: null,
                                    type: 'Person',
                                    country: null,
                                },
                            }),
                    );
                    await unreadable.route(
                        `**/api/artists/${unreadableArtistId}/eligibility`,
                        (route) =>
                            route.fulfill({
                                json: { ineligibleIds: [], eligibleIds: [] },
                            }),
                    );
                    await unreadable.route('**/api/wishlist', (route) =>
                        route.fulfill({
                            json: [{ ...unreadableAlbum(103), formats: [] }],
                        }),
                    );
                    await unreadable.route(
                        `**/api/artists/${unreadableArtistId}/albums?*`,
                        (route) => {
                            const first = route
                                .request()
                                .url()
                                .endsWith('offset=0');
                            return route.fulfill({
                                json: {
                                    albums: [
                                        unreadableAlbum(first ? 101 : 102),
                                    ],
                                    ineligibleIds: [],
                                    nextOffset: first ? 2 : null,
                                    total: 3,
                                    incomplete: incomplete && first,
                                },
                            });
                        },
                    );
                    await unreadable.goto(
                        `${base}/artists/${unreadableArtistId}`,
                    );
                    const status = unreadable
                        .getByRole('status')
                        .filter({ hasText: 'Discography' });
                    const text =
                        'Discography loaded. Some albums from MusicBrainz could not be read.';
                    await unreadable.getByText(text, { exact: true }).waitFor();
                    assert.equal(await status.textContent(), text);
                    assert.ok(((await status.boundingBox())?.height ?? 0) > 0);
                    assert.equal(
                        await unreadable.getByText(/complete/u).count(),
                        0,
                    );
                    const saved = unreadable
                        .getByRole('listitem')
                        .filter({ hasText: 'Readable album 103' });
                    await saved.getByText('On Wishlist').waitFor();
                    assert.equal(
                        await saved.getByText('Saved-only').count(),
                        0,
                    );

                    // The refresh reports it too, until nothing is lost.
                    const refresh = async () => {
                        await openArtistMenu(unreadable, 'Unreadable artist');
                        await unreadable
                            .getByRole('menuitem', {
                                name: 'Refresh discography',
                            })
                            .click();
                    };
                    await refresh();
                    await unreadable
                        .getByText(
                            'Discography refreshed. Some albums could not be read.',
                        )
                        .waitFor();
                    await unreadable.getByText(text, { exact: true }).waitFor();
                    incomplete = false;
                    await refresh();
                    await unreadable
                        .getByText('Discography complete.')
                        .waitFor();
                    await saved.getByText('Saved-only').waitFor();
                } finally {
                    await unreadable.close();
                }
                const portrait = await browser.newPage();
                try {
                    // A failed Artist image offers Retry; a missing one keeps
                    // the placeholder.
                    const portraitArtistId = albumId(98);
                    const credit = encodeURIComponent(
                        JSON.stringify({
                            credit: null,
                            license: 'Public domain',
                            licenseUrl: null,
                            sourceUrl:
                                'https://commons.wikimedia.org/wiki/File:Portrait.png',
                        }),
                    );
                    const found = {
                        contentType: 'image/png',
                        headers: { 'X-Artist-Image-Credit': credit },
                        body: pixel,
                    };
                    let answer: Parameters<Route['fulfill']>[0] | 'offline' = {
                        status: 503,
                    };
                    let imageRequests = 0;
                    const images = heldRequests();
                    await portrait.route(
                        '**/api/artists/*/image',
                        async (route) => {
                            imageRequests += 1;
                            await images.hold();
                            if (answer === 'offline') await route.abort();
                            else await route.fulfill(answer);
                        },
                    );
                    await portrait.route(
                        `**/api/artists/${portraitArtistId}`,
                        (route) =>
                            route.fulfill({
                                json: {
                                    id: portraitArtistId,
                                    name: 'Portrait artist',
                                    disambiguation: null,
                                    type: 'Person',
                                    country: null,
                                },
                            }),
                    );
                    await portrait.route(
                        `**/api/artists/${portraitArtistId}/eligibility`,
                        (route) =>
                            route.fulfill({
                                json: { ineligibleIds: [], eligibleIds: [] },
                            }),
                    );
                    await portrait.route(
                        `**/api/artists/${portraitArtistId}/albums?*`,
                        (route) =>
                            route.fulfill({
                                json: {
                                    albums: [],
                                    ineligibleIds: [],
                                    nextOffset: null,
                                    total: 0,
                                },
                            }),
                    );
                    const error = portrait
                        .getByRole('status')
                        .getByText('Artist image could not be loaded.');
                    const retry = portrait.getByRole('button', {
                        name: 'Retry Artist image',
                    });
                    const placeholder = portrait.getByRole('img', {
                        name: 'Artist image missing',
                    });
                    const loadingImage = portrait.getByText(
                        'Loading Artist image...',
                    );
                    const image = portrait.getByAltText('Portrait artist');

                    await portrait.goto(`${base}/artists/${portraitArtistId}`);
                    await images.held();
                    images.releaseNext();
                    await error.waitFor();
                    for (const next of [
                        { status: 500 },
                        'offline',
                        { ...found, contentType: 'text/html' },
                        { ...found, headers: {} },
                        {
                            ...found,
                            headers: { 'X-Artist-Image-Credit': '%7B%7D' },
                        },
                        { ...found, body: 'not a picture' },
                    ] as const) {
                        answer = next;
                        await retry.click();
                        // The Skeleton replaces the error until the answer.
                        await images.held();
                        await loadingImage.waitFor({ state: 'attached' });
                        assert.equal(await error.count(), 0);
                        images.releaseNext();
                        await error.waitFor();
                        assert.equal(await placeholder.count(), 0);
                    }
                    answer = found;
                    await retry.click();
                    await images.held();
                    images.releaseNext();
                    await image.waitFor();
                    await portrait
                        .getByRole('figure')
                        .getByText('Public domain')
                        .waitFor();
                    assert.equal(await error.count(), 0);
                    assert.equal(await retry.count(), 0);

                    // The ready image is kept: coming back asks for nothing.
                    const requestsWhenReady = imageRequests;
                    await portrait.getByRole('link', { name: 'Back' }).click();
                    await image.waitFor({ state: 'detached' });
                    await portrait.goBack();
                    await image.waitFor();
                    assert.equal(imageRequests, requestsWhenReady);

                    answer = { status: 404 };
                    await portrait.reload();
                    await images.held();
                    images.releaseNext();
                    await placeholder.waitFor();
                    assert.equal(await error.count(), 0);
                    assert.equal(await retry.count(), 0);
                } finally {
                    await portrait.close();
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
