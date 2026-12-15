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

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const artistId = '00000000-0000-0000-0000-000000000090';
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

test(
    'artist aliases and tab state are searchable in the browser',
    { timeout: 90_000 },
    async () => {
        const directory = await mkdtemp(join(tmpdir(), 'discfolio-artist-'));
        const project = join(directory, 'app');
        let child: ChildProcess | undefined;
        let failSecondPage = true;
        let omitCreditsOnce = true;
        const catalogRequests: {
            at: number;
            path: string;
            agent: string | undefined;
        }[] = [];
        const catalog = createServer((request, response) => {
            const url = new URL(request.url ?? '/', 'http://localhost');
            catalogRequests.push({
                at: Date.now(),
                path: url.pathname,
                agent: request.headers['user-agent'],
            });
            response.setHeader('Content-Type', 'application/json');
            if (url.pathname.endsWith('/artist')) {
                assert.match(
                    url.searchParams.get('query') ?? '',
                    /alias:radio\*/u,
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
                assert.equal(url.searchParams.get('limit'), '1');
                const item = pages.flat()[offset];
                const groups = item ? [item] : [];
                if (offset === 1 && omitCreditsOnce && item) {
                    omitCreditsOnce = false;
                    groups[0] = { ...item, 'artist-credit': [] };
                }
                response.end(
                    JSON.stringify({
                        'release-group-count': 9,
                        'release-groups': groups,
                    }),
                );
            } else if (
                url.pathname.endsWith('/release') &&
                url.searchParams.has('release-group')
            ) {
                const album = url.searchParams.get('release-group');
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
                                              album === albumId(2)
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
                await page.setViewportSize({ width: 390, height: 844 });
                await page.goto(`${base}/search`);
                await page.getByLabel('Artist or album').fill('radio');
                await page.keyboard.press('Shift+Tab');
                assert.equal(
                    await page.evaluate(() =>
                        document.activeElement?.textContent?.trim(),
                    ),
                    'Artist',
                );
                assert.equal(
                    await page.evaluate(
                        () =>
                            getComputedStyle(document.activeElement!)
                                .outlineWidth,
                    ),
                    '3px',
                );
                await page.keyboard.press('Enter');
                assert.equal(
                    await page.getByLabel('Artist name').inputValue(),
                    'radio',
                );
                await page.getByLabel('Artist name').press('Enter');
                await page
                    .getByRole('link', {
                        name: /Thom Yorke.*Radiohead singer/u,
                    })
                    .waitFor({ timeout: 15_000 });
                await page.getByRole('button', { name: 'Load more' }).click();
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
                await page.getByLabel('Artist name').fill('debounce');
                await page.waitForTimeout(700);
                assert.equal(debouncedRequest, false);
                await page
                    .getByText('No artists found.')
                    .waitFor({ timeout: 5000 });
                assert.equal(debouncedRequest, true);
                await page.getByLabel('Artist name').fill('fault');
                await page.getByLabel('Artist name').press('Enter');
                await page
                    .getByText('Search unavailable. Please retry.')
                    .waitFor();
                await page.getByRole('button', { name: 'Retry' }).click();
                await page.getByText('No artists found.').waitFor();
                await page.getByLabel('Artist name').fill('stale');
                await page.getByLabel('Artist name').press('Enter');
                await page.getByLabel('Artist name').fill('radio');
                await page.getByLabel('Artist name').press('Enter');
                await page
                    .getByRole('link', {
                        name: /Thom Yorke.*Radiohead singer/u,
                    })
                    .waitFor({ timeout: 15_000 });
                await page.waitForTimeout(3000);
                assert.equal(await page.getByText('Stale artist').count(), 0);
                await page.unroute('**/api/artists/search?*');
                await page
                    .getByRole('button', { name: 'Album', exact: true })
                    .click();
                assert.equal(
                    await page.getByLabel('Artist or album').inputValue(),
                    'radio',
                );
                await page
                    .getByRole('button', { name: 'Advanced search' })
                    .click();
                await page.getByLabel('Artist', { exact: true }).fill('radio');
                await page.getByLabel('Album', { exact: true }).fill('eraser');
                await page
                    .getByRole('button', { name: 'Artist', exact: true })
                    .click();
                assert.equal(
                    await page.getByLabel('Artist name').inputValue(),
                    'radio',
                );
                await page
                    .getByRole('button', { name: 'Album', exact: true })
                    .click();
                assert.equal(
                    await page
                        .getByLabel('Artist', { exact: true })
                        .inputValue(),
                    'radio',
                );
                assert.equal(
                    await page
                        .getByLabel('Album', { exact: true })
                        .inputValue(),
                    'eraser',
                );
                await page
                    .getByRole('button', { name: 'Artist', exact: true })
                    .click();
                await page.getByLabel('Artist name').press('Enter');
                await page
                    .getByRole('link', {
                        name: /Thom Yorke.*Radiohead singer/u,
                    })
                    .click();
                await page
                    .getByRole('heading', { name: 'Thom Yorke' })
                    .waitFor({ timeout: 15_000 });
                await page
                    .getByText('Later', { exact: true })
                    .waitFor({ timeout: 15_000 });
                await page
                    .getByRole('alert')
                    .getByText(/HTTP 500/u)
                    .waitFor({ timeout: 15_000 });
                assert.match(
                    await page.getByRole('status').innerText(),
                    /incomplete.*1 of 9/iu,
                );
                await page.getByRole('button', { name: 'Retry' }).click();
                await page
                    .getByRole('alert')
                    .getByText(/incomplete album artist credits/u)
                    .waitFor({ timeout: 15_000 });
                await page.getByRole('button', { name: 'Retry' }).click();
                await page
                    .getByText('Discography complete')
                    .waitFor({ timeout: 45_000 });
                const albums = page.getByRole('list', { name: 'Discography' });
                assert.deepEqual(
                    await albums.locator('strong').allTextContents(),
                    [
                        'Earlier collaboration',
                        'Another later',
                        'Later',
                        'Mixed releases',
                        'Another unknown',
                        'Unknown',
                    ],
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
                    await albums
                        .getByRole('link', {
                            name: 'Collaborator',
                            exact: true,
                        })
                        .getAttribute('href'),
                    `/artists/${albumId(91)}`,
                );
                await page.route('**/api/library/**', (route) =>
                    route.fulfill({ json: null }),
                );
                await page.route('**/api/wishlist/**', (route) =>
                    route.fulfill({ json: null }),
                );
                await page.route('**/api/albums/*/editions', (route) =>
                    route.fulfill({
                        json: { album: null, userFormats: [], editions: [] },
                    }),
                );
                await page.setViewportSize({ width: 390, height: 300 });
                await albums
                    .getByRole('link', { name: /Earlier collaboration/u })
                    .scrollIntoViewIfNeeded();
                const oldScroll = await page.evaluate(() => window.scrollY);
                await albums
                    .getByRole('link', { name: /Earlier collaboration/u })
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
                await page.getByText('Discography complete').waitFor();
                await page.waitForFunction(
                    (previous) => Math.abs(window.scrollY - previous) < 2,
                    oldScroll,
                );
                await page
                    .getByRole('list', { name: 'Discography' })
                    .getByRole('link', { name: /Earlier collaboration/u })
                    .click();
                await page
                    .getByRole('heading', { name: 'Earlier collaboration' })
                    .waitFor();
                await page
                    .getByRole('link', { name: 'Back to artist' })
                    .click();
                await page.getByText('Discography complete').waitFor();
                await page.waitForFunction(
                    (previous) => Math.abs(window.scrollY - previous) < 2,
                    oldScroll,
                );
                assert.deepEqual(
                    await page
                        .getByRole('list', { name: 'Discography' })
                        .locator('strong')
                        .allTextContents(),
                    [
                        'Earlier collaboration',
                        'Another later',
                        'Later',
                        'Mixed releases',
                        'Another unknown',
                        'Unknown',
                    ],
                );
                await page.goto(`${base}/artists/${albumId(92)}`);
                await page
                    .getByText('No albums found.')
                    .waitFor({ timeout: 15_000 });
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
                assert.ok(
                    catalogRequests.every((request) =>
                        request.agent?.includes('Discfolio/0.1.0'),
                    ),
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
