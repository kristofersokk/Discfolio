import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { test } from 'node:test';
import { chromium, type Page } from 'playwright';

async function openAlbumMenuItem(page: Page, name: string) {
    await page.getByLabel('Album actions').click();
    await page.getByRole('menuitem', { name }).click();
}

test(
    'Album visits show Releases, allow retries, and save Discogs selections',
    { timeout: 120_000 },
    async () => {
        const directory = mkdtempSync(
            join(process.cwd(), '.scratch', 'discovery-browser-'),
        );
        const fontMock = join(directory, 'fonts.cjs');
        writeFileSync(
            fontMock,
            "module.exports = new Proxy({}, { get: () => \"@font-face { font-family: 'Inter'; src: url(https://example.invalid/inter.woff2) format('woff2'); }\" });",
        );
        const server = createServer();
        server.listen(0, '127.0.0.1');
        await once(server, 'listening');
        const address = server.address();
        assert.ok(address && typeof address !== 'string');
        const port = address.port;
        await new Promise<void>((resolve, reject) =>
            server.close((error) => (error ? reject(error) : resolve())),
        );
        const base = `http://127.0.0.1:${port}`;
        const child = spawn(
            process.execPath,
            ['scripts/browser-test-server.mjs'],
            {
                cwd: process.cwd(),
                env: {
                    ...process.env,
                    PORT: String(port),
                    NEXT_FONT_GOOGLE_MOCKED_RESPONSES: fontMock,
                    NEXT_TELEMETRY_DISABLED: '1',
                    DISCFOLIO_CONFIG_DIR: directory,
                    DISCFOLIO_MUSICBRAINZ_URL: 'http://127.0.0.1:1/',
                    DISCFOLIO_ARTWORK_URL: 'http://127.0.0.1:1/',
                    TEMP: directory,
                    TMP: directory,
                },
                stdio: ['ignore', 'pipe', 'pipe'],
            },
        );
        let logs = '';
        child.stdout.on('data', (data: Buffer) => {
            logs += data.toString();
        });
        child.stderr.on('data', (data: Buffer) => {
            logs += data.toString();
        });
        let browser;
        try {
            const deadline = Date.now() + 90_000;
            while (true) {
                if (child.exitCode !== null || Date.now() > deadline)
                    throw new Error(`Server did not start: ${logs}`);
                if (
                    await fetch(base).then(
                        () => true,
                        () => false,
                    )
                )
                    break;
                await new Promise((resolve) => setTimeout(resolve, 250));
            }
            browser = await chromium.launch({
                env: { ...process.env, TEMP: directory, TMP: directory },
            });
            const page = await browser.newPage();
            const id = '00000000-0000-4000-8000-000000000001';
            const release = (number: number, title: string) => ({
                id: `00000000-0000-4000-8000-${String(number).padStart(12, '0')}`,
                title,
                status: 'Official',
                date: null,
                country: null,
                formats: ['cd'],
                uncertain: false,
                editionId: null,
                standard: true,
                ...(number === 10
                    ? {
                          sourceIds: {
                              musicbrainz:
                                  '00000000-0000-4000-8000-000000000010',
                          },
                      }
                    : {}),
            });
            const discogsNotes =
                'This pressing includes a printed inner sleeve and a distinctive label variant. '.repeat(
                    5,
                );
            let writes = 0;
            const discogsSaves: string[] = [];
            let discogsMissingCredentials = false;
            let pageAttempts = 0;
            let offline = false;
            let fresh = false;
            let discoveries = 0;
            const artworkRequests: string[] = [];
            const externalArtworkRequests: string[] = [];
            let exactArtworkMode: 'missing' | 'failed' | 'found' = 'missing';
            let continuePage: (() => void) | undefined;
            let continueRetry: (() => void) | undefined;
            let continueCache: (() => void) | undefined;
            let cacheReady = false;
            const cacheGate = new Promise<void>((resolve) => {
                continueCache = resolve;
            });
            await page.route(
                'https://coverartarchive.org/**',
                async (route) => {
                    externalArtworkRequests.push(
                        new URL(route.request().url()).pathname,
                    );
                    if (route.request().url().includes('/release-group/')) {
                        await route.fulfill({ status: 404 });
                        return;
                    }
                    await route.fulfill({
                        contentType: 'image/png',
                        body: Buffer.from(
                            'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/l2cAAAAASUVORK5CYII=',
                            'base64',
                        ),
                    });
                },
            );
            await page.route('**/api/**', async (route) => {
                const request = route.request();
                const url = new URL(request.url());
                if (url.pathname.endsWith('/discogs-links')) {
                    await route.fulfill({
                        json: {
                            releaseIds: ['777'],
                            ambiguous: false,
                            releases: [
                                {
                                    id: '777',
                                    title: 'Explicit relation only',
                                    artists: ['Artist'],
                                    labels: [],
                                    country: null,
                                    date: null,
                                    formats: [],
                                    identifiers: [],
                                    notes: null,
                                    resourceUrl:
                                        'https://www.discogs.com/release/777',
                                },
                            ],
                            status: 'available',
                            message: null,
                            incomplete: false,
                        },
                    });
                } else if (url.pathname.includes('/api/releases/')) {
                    if (exactArtworkMode === 'failed')
                        await route.fulfill({ status: 503 });
                    else if (exactArtworkMode === 'found')
                        await route.fulfill({
                            contentType: 'image/png',
                            body: Buffer.from(
                                'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/l2cAAAAASUVORK5CYII=',
                                'base64',
                            ),
                        });
                    else await route.fulfill({ status: 404 });
                } else if (url.pathname.endsWith('/artwork')) {
                    artworkRequests.push(
                        url.searchParams.get('edition') ??
                            url.searchParams.get('release') ??
                            'album',
                    );
                    if (
                        url.searchParams.get('edition')?.endsWith('21') ||
                        url.searchParams.get('edition')?.endsWith('22') ||
                        url.searchParams.has('release')
                    ) {
                        await route.fulfill({
                            contentType: 'image/png',
                            body: Buffer.from(
                                'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/l2cAAAAASUVORK5CYII=',
                                'base64',
                            ),
                        });
                    } else await route.fulfill({ status: 404 });
                } else if (url.pathname.endsWith('/discogs-selections')) {
                    if (request.method() === 'POST') {
                        const body = request.postDataJSON();
                        discogsSaves.push(`${body.releaseId}:${body.list}`);
                        await route.fulfill({
                            json: { releaseId: release(99, '').id },
                        });
                    } else
                        await route.fulfill({
                            json: discogsSaves.length
                                ? [
                                      {
                                          localId: release(99, '').id,
                                          releaseId: '555',
                                          release:
                                              offline ||
                                              discogsMissingCredentials
                                                  ? null
                                                  : {
                                                        id: '555',
                                                        title: 'Saved fresh pressing',
                                                        artists: ['Artist'],
                                                        labels: [],
                                                        country: null,
                                                        date: null,
                                                        formats: [],
                                                        identifiers: [],
                                                        notes: 'Fresh notes',
                                                        resourceUrl:
                                                            'https://www.discogs.com/release/555',
                                                    },
                                          status: offline
                                              ? 'provider-failure'
                                              : discogsMissingCredentials
                                                ? 'missing-credentials'
                                                : 'available',
                                      },
                                  ]
                                : [],
                        });
                } else if (url.pathname.endsWith('/discogs-releases')) {
                    await route.fulfill({
                        json: {
                            results: [
                                {
                                    id: '555',
                                    title: 'Search-only pressing',
                                    artists: ['Artist'],
                                    labels: [
                                        {
                                            name: 'Label',
                                            catalogNumber: 'CAT-1',
                                        },
                                    ],
                                    country: 'US',
                                    date: '1998',
                                    formats: [
                                        {
                                            name: 'Vinyl',
                                            quantity: '1',
                                            descriptions: [
                                                '12 inch',
                                                'Anniversary Edition',
                                            ],
                                        },
                                    ],
                                    identifiers: [
                                        {
                                            type: 'Barcode',
                                            value: '123',
                                            description: null,
                                        },
                                    ],
                                    notes: 'Freshly discovered notes',
                                    resourceUrl:
                                        'https://www.discogs.com/release/555',
                                },
                            ],
                            pagination: {
                                page: 1,
                                items: 1,
                                nextPage: null,
                                nextUrl: null,
                                capped: false,
                            },
                            status: 'available',
                            message: null,
                            incomplete: false,
                        },
                    });
                } else if (url.pathname.endsWith('/releases')) {
                    if (offline) {
                        if (request.method() === 'GET')
                            await route.fulfill({
                                json: {
                                    releases: [],
                                    nextOffset: null,
                                    incomplete: true,
                                },
                            });
                        else
                            await route.fulfill({
                                status: 503,
                                json: {
                                    error: 'Catalog offline. Please retry.',
                                },
                            });
                    } else if (request.method() === 'GET') {
                        if (!cacheReady) await cacheGate;
                        await route.fulfill({
                            json: {
                                releases: [
                                    {
                                        ...release(10, 'Z unknown'),
                                        date: 'not-a-date',
                                        formats: [],
                                    },
                                    {
                                        ...release(18, 'Invalid leap day'),
                                        date: '2021-02-29',
                                        formats: [],
                                    },
                                    {
                                        ...release(19, 'Valid leap day'),
                                        date: '2000-02-29',
                                        formats: [],
                                    },
                                    {
                                        ...release(11, 'B tied'),
                                        date: '2021-06',
                                        country: 'US',
                                        formats: ['vinyl', 'cd'],
                                    },
                                    {
                                        ...release(12, 'A tied'),
                                        date: '2021-06',
                                        country: 'GB',
                                        formats: ['cd'],
                                    },
                                    {
                                        ...release(13, 'Year only'),
                                        date: '2021',
                                        formats: ['digital'],
                                    },
                                    {
                                        ...release(14, 'Newest'),
                                        date: '2021-06-02',
                                        country: 'XE',
                                        formats: ['vinyl'],
                                        vinylSizes: ['12-inch'],
                                        vinylCount: 2,
                                        lpCount: 1,
                                        mediaKnown: true,
                                        standard: false,
                                        formatDescriptions: [
                                            'Vinyl, LP, Album, Limited Edition, Gatefold',
                                        ],
                                        metadataSources: {
                                            formatDescriptions: 'discogs',
                                            notes: 'discogs',
                                        },
                                        metadataValues: {
                                            formatDescriptions: {
                                                discogs: [
                                                    'Vinyl, LP, Album, Limited Edition, Gatefold',
                                                ],
                                            },
                                            notes: { discogs: discogsNotes },
                                        },
                                        sourceIds: { discogs: '12345' },
                                        classifications: [
                                            {
                                                name: 'Album',
                                                appliesTo: 'album-group',
                                            },
                                            {
                                                name: 'Single',
                                                appliesTo: 'release',
                                            },
                                            {
                                                name: 'Album',
                                                appliesTo: 'release',
                                            },
                                        ],
                                    },
                                    {
                                        ...release(
                                            15,
                                            'Album (Deluxe Edition)',
                                        ),
                                        standard: false,
                                    },
                                    {
                                        ...release(
                                            16,
                                            'Album (Collector Edition)',
                                        ),
                                        uncertain: true,
                                        standard: false,
                                    },
                                    release(2, 'Cached release'),
                                ],
                                nextOffset: null,
                                incomplete: !fresh,
                                fresh,
                            },
                        });
                    } else if (url.searchParams.get('offset') === '0') {
                        discoveries += 1;
                        await route.fulfill({
                            json: {
                                releases: [
                                    release(3, 'First discovered release'),
                                ],
                                nextOffset: 1,
                                incomplete: false,
                            },
                        });
                    } else {
                        pageAttempts += 1;
                        if (pageAttempts === 1) {
                            await new Promise<void>((resolve) => {
                                continuePage = resolve;
                            });
                            await route.fulfill({
                                status: 503,
                                json: {
                                    error: 'Catalog unavailable. Please retry.',
                                },
                            });
                        } else {
                            await new Promise<void>((resolve) => {
                                continueRetry = resolve;
                            });
                            await route.fulfill({
                                json: {
                                    releases: [
                                        release(4, 'Last discovered release'),
                                        release(3, 'First discovered release'),
                                        {
                                            ...release(
                                                17,
                                                'Album (Remastered Edition)',
                                            ),
                                            standard: false,
                                        },
                                    ],
                                    nextOffset: null,
                                    incomplete: true,
                                },
                            });
                        }
                    }
                } else if (url.pathname.endsWith('/selections')) {
                    if (request.method() !== 'GET') writes += 1;
                    await route.fulfill({
                        json: {
                            editions: [],
                            hasLibrary: false,
                            hasWishlist: false,
                        },
                    });
                } else if (url.pathname.endsWith('/editions')) {
                    await route.fulfill({
                        json:
                            request.method() === 'POST'
                                ? {
                                      ...release(3, 'First discovered release'),
                                      standard: false,
                                  }
                                : {
                                      album: null,
                                      editions: [
                                          {
                                              id: '00000000-0000-4000-8000-000000000022',
                                              name: 'Super Deluxe',
                                              libraryFormats: null,
                                              wishlistFormats: null,
                                          },
                                          {
                                              id: '00000000-0000-4000-8000-000000000021',
                                              name: 'Anniversary',
                                              libraryFormats: null,
                                              wishlistFormats: null,
                                          },
                                      ],
                                  },
                    });
                } else if (url.pathname === `/api/albums/${id}`) {
                    await route.fulfill({
                        json: {
                            id,
                            title: 'Album',
                            artist: 'Artist',
                            year: '1998',
                            credits: [],
                            sourceIds: {
                                discogs: 'https://www.discogs.com/master/77777',
                            },
                            metadataSources: {
                                title: 'discogs',
                                artist: 'discogs',
                                year: 'discogs',
                            },
                        },
                    });
                } else if (
                    url.pathname.includes('/library') ||
                    url.pathname.includes('/wishlist')
                ) {
                    if (request.method() !== 'GET') writes += 1;
                    await route.fulfill({
                        json: url.pathname.endsWith(id) ? null : [],
                    });
                } else {
                    await route.fulfill({
                        status: 404,
                        json: { error: 'Unavailable' },
                    });
                }
            });
            await page.goto(`${base}/albums/${id}`);
            const albumDetails = page.getByRole('region', {
                name: 'Album details',
            });
            await albumDetails
                .getByText('Data provided by Discogs.', { exact: true })
                .first()
                .waitFor();
            assert.equal(
                await albumDetails
                    .getByText('Data provided by Discogs.', { exact: true })
                    .count(),
                3,
            );
            const section = page.getByRole('region', { name: 'Releases' });
            const editionsSection = page.getByRole('region', {
                name: 'Editions',
                exact: true,
            });
            await editionsSection
                .getByRole('heading', { name: 'Standard' })
                .waitFor();
            const standardCard = editionsSection
                .locator('article')
                .filter({ hasText: 'Standard' });
            await standardCard.scrollIntoViewIfNeeded();
            await standardCard.getByText('No artwork').waitFor();
            cacheReady = true;
            assert.ok(continueCache);
            continueCache();
            await standardCard
                .locator('img.album-art-image:not(.album-art-preload)')
                .waitFor({ timeout: 5000 });
            await section
                .getByRole('heading', { name: 'Releases', exact: true })
                .waitFor();
            const discogsResults = section.getByRole('list', {
                name: 'Discogs Release results',
            });
            await discogsResults
                .getByRole('heading', { name: 'Search-only pressing' })
                .waitFor();
            assert.equal(
                await discogsResults
                    .getByText('Data provided by Discogs.', { exact: true })
                    .first()
                    .count(),
                1,
            );
            assert.equal(
                await discogsResults
                    .getByText('Data provided by Discogs.', { exact: true })
                    .count(),
                9,
            );
            await discogsResults
                .getByRole('button', {
                    name: 'Release actions for Search-only pressing',
                })
                .click();
            assert.equal(
                await page
                    .getByRole('menuitem', { name: 'View Release in Discogs' })
                    .getAttribute('href'),
                'https://www.discogs.com/release/555',
            );
            await page.keyboard.press('Escape');
            await page.setViewportSize({ width: 320, height: 844 });
            const releaseTabs = section.getByRole('tablist', {
                name: 'Release formats',
            });
            assert.equal(
                await releaseTabs.evaluate(
                    (element) => getComputedStyle(element).flexWrap,
                ),
                'nowrap',
            );
            assert.equal(
                await releaseTabs.evaluate(
                    (element) => element.scrollWidth > element.clientWidth,
                ),
                true,
            );
            for (const name of [
                'All',
                'Vinyl/LP',
                'CD',
                'Digital',
                'Cassette',
                'Unknown',
            ]) {
                assert.equal(
                    await section
                        .getByRole('tab', { name, exact: true })
                        .count(),
                    1,
                );
            }
            await section
                .getByRole('tab', { name: 'All', exact: true })
                .focus();
            await page.keyboard.press('ArrowRight');
            assert.equal(
                await section
                    .getByRole('tab', { name: 'Vinyl/LP' })
                    .getAttribute('aria-selected'),
                'true',
            );
            await page.keyboard.press('End');
            assert.equal(
                await section
                    .getByRole('tab', { name: 'Unknown' })
                    .getAttribute('aria-selected'),
                'true',
            );
            assert.equal(
                await releaseTabs.evaluate((element) => {
                    const selected = element.querySelector<HTMLElement>(
                        '[aria-selected="true"]',
                    );
                    if (!selected) return false;
                    const list = element.getBoundingClientRect();
                    const tab = selected.getBoundingClientRect();
                    return tab.left >= list.left && tab.right <= list.right;
                }),
                true,
            );
            await page.keyboard.press('Home');
            await section
                .getByText('Cached release', { exact: true })
                .waitFor();
            const cachedTitles = async () =>
                (
                    await section
                        .locator('.edition-editor h3')
                        .allTextContents()
                ).filter(
                    (title) =>
                        title !== 'Explicit relation only' &&
                        title !== 'Search-only pressing' &&
                        ![
                            'First discovered release',
                            'Album (Deluxe Edition)',
                            'Album (Collector Edition)',
                        ].includes(title),
                );
            assert.deepEqual(await cachedTitles(), [
                'Newest',
                'A tied',
                'B tied',
                'Year only',
                'Valid leap day',
                'Cached release',
                'Invalid leap day',
                'Z unknown',
            ]);
            assert.equal(
                await section
                    .locator('.release-card')
                    .filter({ hasText: 'Cached release' })
                    .getByText('Data provided by Discogs.', { exact: true })
                    .count(),
                0,
            );
            const newestCard = section
                .locator('.release-card')
                .filter({ hasText: 'Newest' });
            await newestCard
                .getByText('Official · Europe · 2021-06-02')
                .waitFor();
            await newestCard
                .getByText(
                    '12-inch vinyl (1LP, 1 other vinyl record) · Album · Single',
                    {
                        exact: true,
                    },
                )
                .waitFor();
            await newestCard
                .getByText('Vinyl, LP, Album, Limited Edition, Gatefold', {
                    exact: true,
                })
                .waitFor();
            await newestCard.getByText('Gatefold', { exact: true }).waitFor();
            await newestCard
                .getByText('Limited Edition', { exact: true })
                .waitFor();
            assert.equal(
                await newestCard.getByLabel('Edition').inputValue(),
                'unclassified',
            );
            assert.ok(
                (await newestCard
                    .getByText('Data provided by Discogs.', { exact: true })
                    .count()) > 0,
            );
            assert.equal(
                await newestCard
                    .getByRole('link', { name: 'Data provided by Discogs.' })
                    .count(),
                0,
            );
            const notesDisclosure = newestCard.locator('details.release-notes');
            assert.equal(
                await notesDisclosure.evaluate(
                    (element) => (element as HTMLDetailsElement).open,
                ),
                false,
            );
            const notesSummary = notesDisclosure.locator('summary');
            await notesSummary.focus();
            await page.keyboard.press('Enter');
            assert.equal(
                await notesDisclosure.evaluate(
                    (element) => (element as HTMLDetailsElement).open,
                ),
                true,
            );
            await notesDisclosure
                .getByText(discogsNotes, { exact: true })
                .waitFor();
            assert.ok(
                (await newestCard
                    .getByText('Data provided by Discogs.', { exact: true })
                    .count()) > 0,
            );
            await page.keyboard.press('Space');
            assert.equal(
                await notesDisclosure.evaluate(
                    (element) => (element as HTMLDetailsElement).open,
                ),
                false,
            );
            await newestCard.getByLabel('Release actions for Newest').click();
            const newestMenu = page.getByRole('menu');
            assert.equal(
                await newestMenu
                    .getByRole('menuitem', {
                        name: 'View Release in MusicBrainz',
                    })
                    .count(),
                0,
            );
            const newestDiscogsLink = newestMenu.getByRole('menuitem', {
                name: 'View Release in Discogs',
            });
            await newestDiscogsLink.waitFor();
            assert.equal(
                await newestDiscogsLink.getAttribute('href'),
                'https://www.discogs.com/release/12345',
            );
            await newestMenu
                .getByRole('menuitem', { name: 'View metadata' })
                .click();
            const newestMetadata = page.getByRole('dialog', {
                name: 'Release metadata',
            });
            const formatDescriptionRow = newestMetadata
                .getByRole('row')
                .filter({
                    hasText: 'Vinyl, LP, Album, Limited Edition, Gatefold',
                });
            await formatDescriptionRow
                .getByText('Discogs', { exact: true })
                .waitFor();
            await newestMetadata
                .getByRole('row')
                .filter({ hasText: discogsNotes })
                .getByText('Discogs', { exact: true })
                .waitFor();
            await page.keyboard.press('Escape');
            await newestMetadata.waitFor({ state: 'hidden' });
            await newestCard.getByText('No exact cover').waitFor();
            exactArtworkMode = 'failed';
            await section.getByRole('tab', { name: 'Vinyl/LP' }).click();
            await newestCard
                .getByRole('status')
                .getByText('Artwork could not be loaded.')
                .waitFor();
            exactArtworkMode = 'found';
            await newestCard
                .getByRole('button', { name: 'Retry artwork' })
                .click();
            await newestCard
                .getByAltText('Newest Release front cover')
                .waitFor();
            await section
                .getByRole('tab', { name: 'All', exact: true })
                .click();

            const list = section.getByRole('list', {
                name: 'Release results',
                exact: true,
            });
            assert.equal(
                await list.evaluate(
                    (element) => getComputedStyle(element).overflowY,
                ),
                'auto',
            );
            assert.ok(
                await list.evaluate(
                    (element) => element.scrollHeight > element.clientHeight,
                ),
            );
            assert.equal(
                await section
                    .getByRole('tablist', { name: 'Release formats' })
                    .evaluate(
                        (element) => !element.closest('.release-catalog-list'),
                    ),
                true,
            );
            const releaseFilter = section.getByRole('searchbox', {
                name: 'Filter Releases',
            });
            await releaseFilter.fill('Europe');
            await section
                .getByText('A tied', { exact: true })
                .waitFor({ state: 'detached' });
            assert.deepEqual(await cachedTitles(), ['Newest']);
            await releaseFilter.fill('XE');
            assert.deepEqual(await cachedTitles(), ['Newest']);
            await releaseFilter.fill('GB');
            await section
                .getByText('Newest', { exact: true })
                .waitFor({ state: 'detached' });
            assert.deepEqual(await cachedTitles(), ['A tied']);
            await releaseFilter.fill('2021-06-02');
            await section
                .getByText('A tied', { exact: true })
                .waitFor({ state: 'detached' });
            assert.deepEqual(await cachedTitles(), ['Newest']);
            await section.getByLabel('Sort Releases').selectOption('title');
            await releaseFilter.fill('tied');
            await section
                .getByText('Newest', { exact: true })
                .waitFor({ state: 'detached' });
            assert.deepEqual(await cachedTitles(), ['A tied', 'B tied']);
            await releaseFilter.fill('no matching release');
            await section
                .getByRole('status')
                .getByText('No Releases match these filters.')
                .waitFor();
            await releaseFilter.fill('');
            await section.getByLabel('Sort Releases').selectOption('date');
            await section.getByRole('tab', { name: 'Vinyl/LP' }).click();
            await page.waitForFunction(
                () =>
                    document.querySelector('[role=tab][aria-selected=true]')
                        ?.textContent === 'Vinyl/LP',
            );
            await section
                .getByText('Year only', { exact: true })
                .waitFor({ state: 'detached' });
            assert.deepEqual(await cachedTitles(), ['Newest', 'B tied']);
            await section.getByRole('tab', { name: 'CD', exact: true }).click();
            await page.waitForFunction(
                () =>
                    document.querySelector('[role=tab][aria-selected=true]')
                        ?.textContent === 'CD',
            );
            await section
                .getByText('Newest', { exact: true })
                .waitFor({ state: 'detached' });
            assert.deepEqual(await cachedTitles(), [
                'A tied',
                'B tied',
                'Cached release',
            ]);
            await section.getByRole('tab', { name: 'Unknown' }).click();
            await page.waitForFunction(
                () =>
                    document.querySelector('[role=tab][aria-selected=true]')
                        ?.textContent === 'Unknown',
            );
            await section
                .getByText('A tied', { exact: true })
                .waitFor({ state: 'detached' });
            assert.deepEqual(await cachedTitles(), [
                'Valid leap day',
                'Invalid leap day',
                'Z unknown',
            ]);
            await section
                .getByRole('tab', { name: 'All', exact: true })
                .click();
            await editionsSection
                .getByRole('heading', { name: 'Deluxe Edition' })
                .waitFor();
            assert.deepEqual(
                await editionsSection.locator('article h3').allTextContents(),
                ['Standard', 'Anniversary', 'Deluxe Edition', 'Super Deluxe'],
            );
            await editionsSection
                .locator('article')
                .filter({ hasText: 'Anniversary' })
                .locator('img')
                .waitFor();
            await editionsSection
                .locator('article')
                .filter({ hasText: 'Super Deluxe' })
                .locator('img')
                .waitFor();
            assert.ok(
                artworkRequests.includes(
                    '00000000-0000-4000-8000-000000000021',
                ),
            );
            assert.ok(
                artworkRequests.includes(
                    '00000000-0000-4000-8000-000000000022',
                ),
            );
            assert.ok(artworkRequests.includes('album'));
            await page.waitForFunction(
                (albumId) =>
                    Array.from(document.querySelectorAll('article')).some(
                        (article) => {
                            const image =
                                article.querySelector<HTMLImageElement>(
                                    `.album-art[data-album-id="${albumId}"] img.album-art-image:not(.album-art-preload)`,
                                );
                            return (
                                article.textContent?.includes(
                                    'Deluxe Edition',
                                ) &&
                                image?.complete &&
                                image.naturalWidth > 0
                            );
                        },
                    ),
                id,
            );
            assert.equal(externalArtworkRequests.length, 0);
            assert.equal(
                await editionsSection
                    .getByRole('heading', { name: 'Collector Edition' })
                    .count(),
                0,
            );
            assert.equal(
                await section
                    .locator('.edition-editor')
                    .filter({ hasText: 'Album (Collector Edition)' })
                    .getByRole('combobox')
                    .inputValue(),
                'unclassified',
            );
            await section
                .getByText('First discovered release', { exact: true })
                .waitFor();
            await section.getByText(/Loading releases/u).waitFor();
            const discoveredEdition = section
                .locator('.edition-editor')
                .filter({ hasText: 'First discovered release' })
                .getByRole('combobox');
            await discoveredEdition.selectOption('unclassified');
            await discoveredEdition.waitFor({ state: 'visible' });
            await page.waitForFunction(() =>
                Array.from(document.querySelectorAll('.edition-editor')).some(
                    (element) =>
                        element.textContent?.includes(
                            'First discovered release',
                        ) &&
                        element.querySelector('select')?.value ===
                            'unclassified',
                ),
            );
            assert.equal(await discoveredEdition.inputValue(), 'unclassified');
            await openAlbumMenuItem(page, 'Manage Library');
            await page
                .getByRole('dialog')
                .getByLabel('New Edition name')
                .waitFor();
            assert.equal(
                await page
                    .getByRole('dialog')
                    .getByLabel('Deluxe Edition')
                    .count(),
                1,
            );
            await page
                .getByRole('dialog')
                .getByRole('button', { name: 'Close' })
                .click();
            assert.ok(continuePage);
            continuePage();
            await section
                .getByRole('alert')
                .getByText(/Catalog unavailable/u)
                .waitFor();
            assert.equal(
                await section.getByText('Cached release').isVisible(),
                true,
            );
            assert.equal(
                await section.getByText('First discovered release').isVisible(),
                true,
            );
            await section
                .getByRole('button', { name: 'Retry', exact: true })
                .click();
            await openAlbumMenuItem(page, 'Manage Library');
            await page.waitForFunction(
                () => document.querySelector('[role=dialog]') !== null,
            );
            await page.getByRole('dialog').getByLabel('Standard').check();
            await page.getByRole('dialog').getByLabel('Super Deluxe').check();
            const superDeluxe = page.getByRole('dialog').getByRole('group', {
                name: 'Super Deluxe',
            });
            await superDeluxe
                .getByText('Choose exact Releases', { exact: true })
                .click();
            const uncertainRelease = superDeluxe.getByRole('checkbox', {
                name: /Album \(Collector Edition\).*Unclassified/u,
            });
            await uncertainRelease.check();
            while (!continueRetry)
                await new Promise((resolve) => setTimeout(resolve, 10));
            continueRetry();
            await page
                .getByRole('dialog')
                .getByLabel('Remastered Edition')
                .waitFor({ timeout: 5000 });
            assert.equal(
                await page
                    .getByRole('dialog')
                    .getByLabel('Standard')
                    .isChecked(),
                true,
            );
            assert.equal(await uncertainRelease.isChecked(), true);
            await uncertainRelease.uncheck();
            await page.getByRole('dialog').getByLabel('Super Deluxe').uncheck();
            await page
                .getByRole('dialog')
                .getByLabel('Remastered Edition')
                .check();
            assert.equal(
                await page
                    .getByRole('dialog')
                    .getByLabel('Remastered Edition')
                    .isChecked(),
                true,
            );
            await page
                .getByRole('dialog')
                .getByLabel('Remastered Edition')
                .uncheck();
            await page.getByRole('dialog').getByLabel('Standard').uncheck();
            await page
                .getByRole('dialog')
                .getByRole('button', { name: 'Close' })
                .click();
            await section.getByText('Last discovered release').waitFor();
            const explicitlyLinked = section.getByRole('list', {
                name: 'Explicitly linked Discogs Releases',
            });
            await explicitlyLinked
                .getByRole('heading', { name: 'Explicit relation only' })
                .waitFor();
            assert.equal(
                await explicitlyLinked
                    .getByText('Data provided by Discogs.', { exact: true })
                    .first()
                    .count(),
                1,
            );
            await explicitlyLinked
                .getByRole('button', {
                    name: 'Release actions for Explicit relation only',
                })
                .click();
            assert.equal(
                await page
                    .getByRole('menuitem', { name: 'View Release in Discogs' })
                    .getAttribute('href'),
                'https://www.discogs.com/release/777',
            );
            await page.keyboard.press('Escape');
            assert.equal(await discoveredEdition.inputValue(), 'unclassified');
            await section.getByText(/incomplete/iu).waitFor();
            assert.equal(
                await section
                    .getByRole('button', { name: 'Retry', exact: true })
                    .isVisible(),
                true,
            );
            assert.equal(writes, 0);
            fresh = true;
            const beforeReload = discoveries;
            await page.reload();
            await section.getByText('Cached release').waitFor();
            await openAlbumMenuItem(page, 'Refresh releases');
            await section.getByText('First discovered release').waitFor();
            assert.equal(discoveries, beforeReload + 1);
            fresh = false;
            offline = true;
            await page.reload();
            await section
                .getByRole('alert')
                .getByText(/Catalog offline/u)
                .waitFor();
            assert.equal(
                await section
                    .getByRole('button', { name: 'Retry', exact: true })
                    .isVisible(),
                true,
            );
            await openAlbumMenuItem(page, 'Manage Library');
            await page.getByRole('dialog').getByLabel('Standard').check();
            assert.equal(
                await page
                    .getByRole('dialog')
                    .getByLabel('CD', { exact: true })
                    .isEnabled(),
                true,
            );
            assert.equal(writes, 0);
            await page
                .getByRole('dialog')
                .getByRole('button', { name: 'Close' })
                .click();
            offline = false;
            await page.reload();
            await discogsResults
                .getByRole('button', { name: 'Save to Library' })
                .click();
            await section.getByText('Saved fresh pressing').waitFor();
            const savedDiscogsResults = section.getByRole('list', {
                name: 'Saved Discogs Releases',
            });
            await savedDiscogsResults
                .getByRole('button', { name: 'Add to Wishlist' })
                .click();
            assert.deepEqual(discogsSaves, ['555:library', '555:wishlist']);
            await section.getByText('Fresh notes').waitFor();
            assert.equal(
                await section
                    .getByRole('list', { name: 'Discogs Release results' })
                    .getByRole('heading', { name: 'Search-only pressing' })
                    .count(),
                0,
            );
            await page.reload();
            await section.getByText('Saved fresh pressing').waitFor();
            offline = true;
            await page.reload();
            await section
                .getByText(/Some saved Discogs details are unavailable/)
                .waitFor();
            assert.equal(
                await section.getByText('Saved fresh pressing').count(),
                0,
            );
            offline = false;
            discogsMissingCredentials = true;
            await page.reload();
            await section
                .getByText(/Some saved Discogs details are unavailable/)
                .waitFor();
            assert.equal(
                await section.getByText('Saved fresh pressing').count(),
                0,
            );
        } finally {
            await browser?.close();
            if (child.exitCode === null) {
                const exited = once(child, 'exit');
                child.kill('SIGTERM');
                await exited;
            }
            rmSync(directory, { recursive: true, force: true });
        }
    },
);
