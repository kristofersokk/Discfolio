import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { test } from 'node:test';
import { isDeepStrictEqual } from 'node:util';
import { chromium, type Page } from 'playwright';
import { waitForServer } from './support/wait-for-server.ts';
import { heldRequests } from './support/held-requests.ts';
import { readUntil } from './support/read-until.ts';

async function openAlbumMenuItem(page: Page, name: string) {
    await page.getByLabel('Album actions').click();
    await page.getByRole('menuitem', { name }).click();
}

test(
    'Album visits show MusicBrainz Releases and allow retries',
    { timeout: 120_000 },
    async () => {
        const directory = mkdtempSync(
            join(process.cwd(), '.scratch', 'discovery-browser-'),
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
                windowsHide: true,
                cwd: process.cwd(),
                env: {
                    ...process.env,
                    PORT: String(port),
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
            await waitForServer(base, child, { logs: () => logs });
            browser = await chromium.launch({
                env: { ...process.env, TEMP: directory, TMP: directory },
            });
            const page = await browser.newPage();
            const id = '00000000-0000-4000-8000-000000000001';
            // The Album's derived Editions. The Standard edition's artwork
            // comes from its Releases, so it appears once they are cached.
            const standardId = '00000000-0000-4000-8000-0000000000e1';
            const unknownId = '00000000-0000-4000-8000-000000000021';
            const release = (number: number, title: string) => ({
                id: `00000000-0000-4000-8000-${String(number).padStart(12, '0')}`,
                title,
                status: 'Official',
                date: null,
                country: null,
                formats: ['cd'],
                uncertain: false,
                editionId: standardId,
                ...(number === 10
                    ? {
                          sourceIds: {
                              musicbrainz:
                                  '00000000-0000-4000-8000-000000000010',
                          },
                      }
                    : {}),
            });
            const newestDiscs = [
                {
                    position: 1,
                    format: '12" Vinyl',
                    title: 'Act I (Autumn) / Act II (Winter)',
                    trackCount: 8,
                },
                {
                    position: 2,
                    format: '12" Vinyl',
                    title: 'Act III (Spring) / Act IV (Summer)',
                    trackCount: 9,
                },
            ];
            const newestIdentification = {
                disambiguation: 'marigold yellow vinyl',
                barcode: '199806983331',
                labels: [
                    {
                        id: 'c4f89a2b-8b94-4557-947a-75dc25b0a655',
                        name: 'Human Re Sources',
                        catalogNumber: 'TMMCHLP01',
                    },
                    { id: null, name: null, catalogNumber: '[none]' },
                ],
                releaseEvents: [
                    { country: 'XE', date: '2021-06-02' },
                    { country: 'GB', date: null },
                ],
                quality: 'high',
            };
            const releaseNotes =
                'This pressing includes a printed inner sleeve and a distinctive label variant. '.repeat(
                    5,
                );
            let writes = 0;
            const discogsRequests: string[] = [];
            let pageAttempts = 0;
            let offline = false;
            let fresh = false;
            let storedIncomplete = false;
            let discoveries = 0;
            const artworkRequests: string[] = [];
            const externalArtworkRequests: string[] = [];
            let exactArtworkMode: 'missing' | 'held' | 'failed' | 'found' =
                'missing';
            let releaseExactArtwork = () => {};
            const exactArtworkGate = new Promise<void>((resolveArtwork) => {
                releaseExactArtwork = resolveArtwork;
            });
            let continuePage: (() => void) | undefined;
            const retry = heldRequests();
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
                if (url.pathname.toLowerCase().includes('discogs'))
                    discogsRequests.push(url.pathname);
                if (url.pathname.includes('/api/releases/')) {
                    if (exactArtworkMode === 'held') await exactArtworkGate;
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
                        url.searchParams.get('edition') === unknownId ||
                        (url.searchParams.get('edition') === standardId &&
                            cacheReady) ||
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
                                        // No country has this code.
                                        country: 'QQ',
                                        releaseEvents: [
                                            { country: 'QQ', date: '2021' },
                                        ],
                                        formats: ['digital'],
                                        packaging: 'None',
                                        barcode: '',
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
                                        editionId: unknownId,
                                        formatDescriptions: [
                                            'Vinyl, LP, Album, Limited Edition, Gatefold',
                                        ],
                                        discs: newestDiscs,
                                        trackCount: 17,
                                        ...newestIdentification,
                                        metadataSources: {
                                            formatDescriptions: 'musicbrainz',
                                            notes: 'musicbrainz',
                                            discs: 'musicbrainz',
                                            trackCount: 'musicbrainz',
                                            ...Object.fromEntries(
                                                Object.keys(
                                                    newestIdentification,
                                                ).map((field) => [
                                                    field,
                                                    'musicbrainz',
                                                ]),
                                            ),
                                        },
                                        metadataValues: {
                                            ...Object.fromEntries(
                                                Object.entries(
                                                    newestIdentification,
                                                ).map(([field, value]) => [
                                                    field,
                                                    { musicbrainz: value },
                                                ]),
                                            ),
                                            discs: {
                                                musicbrainz: newestDiscs,
                                            },
                                            trackCount: { musicbrainz: 17 },
                                            formatDescriptions: {
                                                musicbrainz: [
                                                    'Vinyl, LP, Album, Limited Edition, Gatefold',
                                                ],
                                            },
                                            notes: {
                                                musicbrainz: releaseNotes,
                                            },
                                        },
                                        sourceIds: {
                                            musicbrainz:
                                                '00000000-0000-4000-8000-000000000014',
                                        },
                                        classifications: [
                                            {
                                                name: 'Album',
                                            },
                                            {
                                                name: 'Single',
                                            },
                                            {
                                                name: 'Album',
                                            },
                                        ],
                                    },
                                    {
                                        ...release(
                                            15,
                                            'Album (Deluxe Edition)',
                                        ),
                                        editionId: unknownId,
                                    },
                                    {
                                        ...release(
                                            16,
                                            'Album (Collector Edition)',
                                        ),
                                        uncertain: true,
                                        editionId: unknownId,
                                    },
                                    release(2, 'Cached release'),
                                ],
                                nextOffset: null,
                                incomplete: !fresh || storedIncomplete,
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
                            await retry.hold();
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
                                            editionId: unknownId,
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
                            editions: [
                                {
                                    id: standardId,
                                    kind: 'standard',
                                    name: 'Standard edition',
                                    derivedName: 'Standard edition',
                                    formats: [],
                                    libraryFormats: null,
                                    wishlistFormats: null,
                                    libraryCopyCount: 0,
                                },
                                {
                                    id: unknownId,
                                    kind: 'unknown',
                                    name: 'Unknown edition',
                                    derivedName: 'Unknown edition',
                                    formats: [],
                                    libraryFormats: null,
                                    wishlistFormats: null,
                                    libraryCopyCount: 0,
                                },
                            ],
                            hasLibrary: false,
                            hasWishlist: false,
                        },
                    });
                } else if (url.pathname.endsWith('/editions')) {
                    if (request.method() !== 'GET') writes += 1;
                    await route.fulfill({
                        json: {
                            album: null,
                            editions: [
                                {
                                    id: standardId,
                                    kind: 'standard',
                                    name: 'Standard edition',
                                    derivedName: 'Standard edition',
                                    movedReleaseIds: [],
                                    formats: ['cd'],
                                    releaseIds: [],
                                },
                                {
                                    id: unknownId,
                                    kind: 'unknown',
                                    name: 'Unknown edition',
                                    derivedName: 'Unknown edition',
                                    movedReleaseIds: [],
                                    formats: ['vinyl', 'cd'],
                                    releaseIds: [],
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
                            sourceIds: { musicbrainz: id },
                            metadataSources: {
                                title: 'musicbrainz',
                                artist: 'musicbrainz',
                                year: 'musicbrainz',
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
                .getByRole('heading', { name: 'Album' })
                .first()
                .waitFor();
            const section = page.getByRole('region', { name: 'Releases' });
            const editionsSection = page.getByRole('region', {
                name: 'Editions',
                exact: true,
            });
            await editionsSection
                .getByRole('heading', { name: 'Standard edition' })
                .waitFor();
            const standardCard = editionsSection
                .locator('article')
                .filter({ hasText: 'Standard edition' });
            await standardCard.scrollIntoViewIfNeeded();
            await standardCard
                .getByRole('img', { name: 'Album cover missing' })
                .waitFor();
            cacheReady = true;
            assert.ok(continueCache);
            continueCache();
            await standardCard
                .locator('img.album-art-image:not(.album-art-preload)')
                .waitFor({ timeout: 5000 });
            await section
                .getByRole('heading', { name: 'Releases', exact: true })
                .waitFor();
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
                    await section.locator('.release-row h4').allTextContents()
                ).filter(
                    (title) =>
                        ![
                            'First discovered release',
                            'Album (Deluxe Edition)',
                            'Album (Collector Edition)',
                        ].includes(title),
                );
            // Newest first within each Edition; Newest has no tracklist, so
            // it is in the Unknown edition after the Standard edition.
            // Rows stay mounted across tabs, so leaving rows fade out for a
            // moment before they leave the DOM: wait for the expected titles.
            const expectCachedTitles = async (expected: string[]) => {
                assert.deepEqual(
                    await readUntil(
                        cachedTitles,
                        (titles) => isDeepStrictEqual(titles, expected),
                        5_000,
                    ),
                    expected,
                );
            };
            await expectCachedTitles([
                'A tied',
                'B tied',
                'Year only',
                'Valid leap day',
                'Cached release',
                'Invalid leap day',
                'Z unknown',
                'Newest',
            ]);
            const newestCard = section
                .locator('.release-row')
                .filter({ hasText: 'Newest' });
            // Alone in its Edition, the date shows only its year.
            await newestCard.getByText('Official · Europe +1 · 2021').waitFor();
            assert.equal(
                await newestCard.locator('time').getAttribute('datetime'),
                '2021-06-02',
            );
            // The disambiguation is a badge under the title. The disc count,
            // disc formats, vinyl counts, tracks, Packaging (unknown, although
            // the stored format description names one) and classifications are
            // chips.
            await newestCard
                .getByText('marigold yellow vinyl', { exact: true })
                .waitFor();
            const newestDetails = newestCard.getByRole('list', {
                name: 'Release details',
            });
            await newestDetails.waitFor();
            assert.deepEqual(
                await newestDetails.getByRole('listitem').allTextContents(),
                [
                    '2 discs',
                    '2× 12" Vinyl',
                    '1LP, 1 other vinyl record',
                    '17 tracks',
                    'UnknownPackaging unknown',
                    'Album',
                    'Single',
                ],
            );
            assert.equal(
                await newestDetails
                    .locator('[data-slot="release-detail-icon"]')
                    .count(),
                7,
                'every chip has its icon',
            );
            // MusicBrainz's own format description is only in the Release's
            // metadata dialog, checked below.
            assert.deepEqual(
                await section
                    .locator('.release-row')
                    .filter({ hasText: /MusicBrainz format|Gatefold/u })
                    .allTextContents(),
                [],
                'no Release row shows a MusicBrainz format',
            );
            // Unknown details are muted dashed chips in the same row, and a
            // Release without Packaging has no chip for it.
            const yearOnlyChips = section
                .locator('.release-row')
                .filter({ hasText: 'Year only' })
                .getByRole('list', { name: 'Release details' })
                .getByRole('listitem');
            assert.deepEqual(await yearOnlyChips.allTextContents(), [
                'UnknownDiscs unknown',
                'Digital',
                'UnknownTracks unknown',
            ]);
            const unknownChip = yearOnlyChips.filter({
                hasText: 'Tracks unknown',
            });
            await unknownChip.waitFor();
            assert.equal(
                await unknownChip.evaluate(
                    (element) => getComputedStyle(element).borderStyle,
                ),
                'dashed',
            );
            // It reads "Unknown" beside its icon and names the detail to
            // assistive technology and in its tooltip.
            assert.equal(
                await unknownChip
                    .locator('span[aria-hidden="true"]')
                    .textContent(),
                'Unknown',
            );
            assert.equal(
                await unknownChip.ariaSnapshot(),
                '- listitem "Tracks unknown"',
            );
            assert.equal(
                await unknownChip.getAttribute('title'),
                'Tracks unknown',
            );
            assert.equal(
                await unknownChip
                    .locator('[data-slot="release-detail-icon"]')
                    .count(),
                1,
            );
            // A Release shows the Edition derived from its tracklist; nobody
            // assigns it by hand.
            await section
                .getByRole('region', { name: 'Unknown edition', exact: true })
                .locator('.release-row')
                .filter({ hasText: 'Newest' })
                .waitFor();
            assert.equal(
                await section
                    .getByRole('combobox', { name: 'Edition', exact: true })
                    .count(),
                0,
            );
            assert.equal(
                await section.getByText(/Edition suggestions/u).count(),
                0,
            );
            assert.equal(
                await section.getByText(/Ambiguous match/u).count(),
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
                .getByText(releaseNotes, { exact: true })
                .waitFor();
            await page.keyboard.press('Space');
            assert.equal(
                await notesDisclosure.evaluate(
                    (element) => (element as HTMLDetailsElement).open,
                ),
                false,
            );
            await newestCard.getByLabel('Release actions for Newest').click();
            const newestMenu = page.getByRole('menu');
            const newestMusicBrainzLink = newestMenu.getByRole('menuitem', {
                name: 'View Newest in MusicBrainz',
            });
            await newestMusicBrainzLink.waitFor();
            assert.equal(
                await newestMusicBrainzLink.getAttribute('href'),
                'https://musicbrainz.org/release/00000000-0000-4000-8000-000000000014',
            );
            assert.deepEqual(
                await newestMenu.getByRole('menuitem').allTextContents(),
                ['Move to Edition…', 'View metadata', 'View in MusicBrainz'],
            );
            await newestMenu
                .getByRole('menuitem', { name: 'View metadata' })
                .click();
            const newestMetadata = page.getByRole('dialog', {
                name: 'Release metadata',
            });
            await newestMetadata
                .getByRole('row')
                .filter({ hasText: releaseNotes })
                .getByText('MusicBrainz', { exact: true })
                .waitFor();
            await newestMetadata
                .getByRole('row')
                .filter({
                    hasText:
                        'Disc 1: 12" Vinyl, Act I (Autumn) / Act II (Winter), 8 tracks; Disc 2: 12" Vinyl, Act III (Spring) / Act IV (Summer), 9 tracks',
                })
                .getByText('MusicBrainz', { exact: true })
                .waitFor();
            await newestMetadata
                .getByRole('row', { name: /^Track count 17 MusicBrainz/u })
                .waitFor();
            for (const row of [
                'Original format descriptions Vinyl, LP, Album, Limited Edition, Gatefold MusicBrainz · Displayed',
                'Disambiguation marigold yellow vinyl MusicBrainz · Displayed',
                'Barcode 199806983331 MusicBrainz · Displayed',
                'Labels Human Re Sources, TMMCHLP01; Unknown label, no catalog number MusicBrainz · Displayed',
                'Country Europe Unknown · Displayed',
                'Release events Europe, 2021-06-02; United Kingdom, date unknown MusicBrainz · Displayed',
                'Data quality High MusicBrainz · Displayed',
                // A classification is its name alone, listed once.
                'Classifications Album, Single Unknown · Displayed',
                // Status is displayed without a stored source value.
                'Status Official Unknown · Displayed',
                // Packaging is the one identification detail nobody knows.
                'Packaging Unknown None',
            ])
                await newestMetadata
                    .getByRole('row', { name: row, exact: true })
                    .waitFor();
            await page.keyboard.press('Escape');
            await newestMetadata.waitFor({ state: 'hidden' });
            // A Release without media lists its discs and track count as
            // unknown in the metadata table, as its chips do.
            await section
                .locator('.release-row')
                .filter({ hasText: 'Year only' })
                .getByLabel('Release actions for Year only')
                .click();
            await page
                .getByRole('menu')
                .getByRole('menuitem', { name: 'View metadata' })
                .click();
            const yearOnlyMetadata = page.getByRole('dialog', {
                name: 'Release metadata',
            });
            for (const row of [
                'Discs Unknown None',
                'Track count Unknown None',
                // It has no Packaging and no barcode, unlike unknown ones.
                'Packaging No packaging Unknown · Displayed',
                'Barcode No barcode Unknown · Displayed',
                // A code without a name stays as it is.
                'Country QQ Unknown · Displayed',
                'Release events QQ, 2021 Unknown · Displayed',
            ])
                await yearOnlyMetadata
                    .getByRole('row', { name: row, exact: true })
                    .waitFor();
            await page.keyboard.press('Escape');
            await yearOnlyMetadata.waitFor({ state: 'hidden' });
            await newestCard
                .getByRole('img', { name: 'Release cover missing' })
                .waitFor();
            // While the exact cover is held, a busy Skeleton of the cover's
            // size stands in for it, announced only to screen readers.
            // Rows stay mounted across tabs, so remount this one by filtering
            // it away; a missing cover is not cached and loads again.
            const hideFilter = section.getByRole('searchbox', {
                name: 'Filter Releases',
            });
            await hideFilter.fill('zzz');
            await newestCard.waitFor({ state: 'detached' });
            exactArtworkMode = 'held';
            await hideFilter.fill('');
            const coverLoading = newestCard.locator('[aria-busy="true"]');
            await coverLoading
                .getByRole('status')
                .getByText('Loading exact cover...')
                .waitFor({ state: 'attached' });
            const statusBox = await coverLoading
                .getByText('Loading exact cover...')
                .boundingBox();
            assert.ok(
                statusBox === null ||
                    (statusBox.width <= 1 && statusBox.height <= 1),
            );
            const coverSkeleton = coverLoading.locator(
                '[data-slot="skeleton"]',
            );
            assert.equal(await coverSkeleton.isVisible(), true);
            const coverBox = await coverSkeleton.boundingBox();
            assert.ok(
                coverBox && Math.abs(coverBox.width - coverBox.height) <= 1,
            );
            // A failed load replaces the Skeleton with the error and Retry.
            exactArtworkMode = 'failed';
            releaseExactArtwork();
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

            assert.equal(
                await section
                    .getByRole('tablist', { name: 'Release formats' })
                    .evaluate((element) => !element.closest('.release-groups')),
                true,
            );
            const releaseFilter = section.getByRole('searchbox', {
                name: 'Filter Releases',
            });
            await releaseFilter.fill('Europe');
            await section
                .getByText('A tied', { exact: true })
                .waitFor({ state: 'detached' });
            await expectCachedTitles(['Newest']);
            await releaseFilter.fill('XE');
            await expectCachedTitles(['Newest']);
            await releaseFilter.fill('GB');
            await section
                .getByText('Newest', { exact: true })
                .waitFor({ state: 'detached' });
            await expectCachedTitles(['A tied']);
            await releaseFilter.fill('2021-06-02');
            await section
                .getByText('A tied', { exact: true })
                .waitFor({ state: 'detached' });
            await expectCachedTitles(['Newest']);
            await section.getByLabel('Sort by').selectOption('title');
            await releaseFilter.fill('tied');
            await section
                .getByText('Newest', { exact: true })
                .waitFor({ state: 'detached' });
            await expectCachedTitles(['A tied', 'B tied']);
            await releaseFilter.fill('no matching release');
            await section
                .getByRole('status')
                .getByText('No Releases match “no matching release”.')
                .waitFor();
            await releaseFilter.fill('');
            await section.getByLabel('Sort by').selectOption('date');
            await section.getByRole('tab', { name: 'Vinyl/LP' }).click();
            await page.waitForFunction(
                () =>
                    document.querySelector('[role=tab][aria-selected=true]')
                        ?.textContent === 'Vinyl/LP',
            );
            await section
                .getByText('Year only', { exact: true })
                .waitFor({ state: 'detached' });
            await expectCachedTitles(['B tied', 'Newest']);
            await section.getByRole('tab', { name: 'CD', exact: true }).click();
            await page.waitForFunction(
                () =>
                    document.querySelector('[role=tab][aria-selected=true]')
                        ?.textContent === 'CD',
            );
            await section
                .getByText('Newest', { exact: true })
                .waitFor({ state: 'detached' });
            await expectCachedTitles(['A tied', 'B tied', 'Cached release']);
            await section.getByRole('tab', { name: 'Unknown' }).click();
            await page.waitForFunction(
                () =>
                    document.querySelector('[role=tab][aria-selected=true]')
                        ?.textContent === 'Unknown',
            );
            await section
                .getByText('A tied', { exact: true })
                .waitFor({ state: 'detached' });
            await expectCachedTitles([
                'Valid leap day',
                'Invalid leap day',
                'Z unknown',
            ]);
            await section
                .getByRole('tab', { name: 'All', exact: true })
                .click();
            assert.deepEqual(
                await editionsSection.locator('article h3').allTextContents(),
                ['Standard edition', 'Unknown edition'],
            );
            await editionsSection
                .locator('article')
                .filter({ hasText: 'Unknown edition' })
                .locator('img')
                .waitFor();
            assert.ok(artworkRequests.includes(standardId));
            assert.ok(artworkRequests.includes(unknownId));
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
                                    'Unknown edition',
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
                await editionsSection.getByRole('heading').count(),
                3,
                'the section heading and one heading per derived Edition',
            );
            await section
                .getByText('First discovered release', { exact: true })
                .waitFor();
            await section.getByText(/Loading releases/u).waitFor();
            const discoveredEdition = section
                .getByRole('region', { name: 'Standard edition', exact: true })
                .locator('.release-row')
                .filter({ hasText: 'First discovered release' });
            await discoveredEdition.waitFor();
            await openAlbumMenuItem(page, 'Manage Library');
            await page
                .getByRole('dialog')
                .getByLabel('Standard edition', { exact: true })
                .waitFor();
            assert.equal(
                await page
                    .getByRole('dialog')
                    .getByLabel('New Edition name')
                    .count(),
                0,
            );
            assert.equal(
                await page
                    .getByRole('dialog')
                    .getByLabel('Unknown edition', { exact: true })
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
            await page
                .getByRole('dialog')
                .getByLabel('Standard edition', { exact: true })
                .check();
            await page
                .getByRole('dialog')
                .getByLabel('Unknown edition', { exact: true })
                .check();
            const unknownEdition = page.getByRole('dialog').getByRole('group', {
                name: 'Unknown edition',
            });
            await unknownEdition
                .getByText('Choose exact Releases', { exact: true })
                .click();
            const uncertainRelease = unknownEdition.getByRole('checkbox', {
                name: /Album \(Collector Edition\)/u,
            });
            await uncertainRelease.check();
            await retry.held();
            retry.releaseAll();
            // Discovery finishing while the dialog is open keeps the unsaved
            // selections.
            await page.waitForFunction(() =>
                Array.from(document.querySelectorAll('.release-row')).some(
                    (card) =>
                        card.textContent?.includes(
                            'Album (Remastered Edition)',
                        ),
                ),
            );
            assert.equal(
                await page
                    .getByRole('dialog')
                    .getByLabel('Standard edition', { exact: true })
                    .isChecked(),
                true,
            );
            assert.equal(await uncertainRelease.isChecked(), true);
            await uncertainRelease.uncheck();
            await page
                .getByRole('dialog')
                .getByLabel('Unknown edition', { exact: true })
                .uncheck();
            await page
                .getByRole('dialog')
                .getByLabel('Standard edition', { exact: true })
                .uncheck();
            await page
                .getByRole('dialog')
                .getByRole('button', { name: 'Close' })
                .click();
            await section.getByText('Last discovered release').waitFor();
            await discoveredEdition.waitFor();
            // A newly discovered Release shows its derived Edition.
            await section
                .getByRole('region', { name: 'Unknown edition', exact: true })
                .locator('.release-row')
                .filter({ hasText: 'Album (Remastered Edition)' })
                .waitFor();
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
            // A fresh discovery that lost items is not repeated, but the page
            // says so and offers a retry.
            storedIncomplete = true;
            await page.reload();
            await section
                .getByRole('button', { name: 'Retry', exact: true })
                .waitFor();
            assert.equal(
                await section
                    .getByText(/Catalog results may be incomplete/u)
                    .isVisible(),
                true,
            );
            assert.equal(discoveries, beforeReload);
            storedIncomplete = false;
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
            await page
                .getByRole('dialog')
                .getByLabel('Standard edition', { exact: true })
                .check();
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
            await section.getByText('Cached release').waitFor();
            assert.equal(await page.getByText(/Discogs/u).count(), 0);
            assert.deepEqual(discogsRequests, []);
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
