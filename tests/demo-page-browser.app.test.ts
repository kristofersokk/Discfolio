import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { chromium } from 'playwright';
import {
    demoPageArtistIds,
    failedImageArtist,
    previewArtistDescriptions,
    previewArtists,
    unreadableItemArtist,
} from '@/demo-mode/fixtures';
import { waitForServer } from './support/wait-for-server.ts';

/** What the demo's downloader stores for an Artist image it verified. */
const storedImage = {
    contentType: 'image/png',
    data: 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/l3sAAAAASUVORK5CYII=',
    credit: 'Demo Photographer',
    license: 'CC BY 2.0',
    licenseUrl: 'https://creativecommons.org/licenses/by/2.0/',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Demo_portrait.png',
};

const cc0Image = {
    ...storedImage,
    credit: 'Demo dedicator',
    license: 'CC0',
    licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Demo_CC0.png',
};
const publicDomainImage = {
    ...storedImage,
    credit: null,
    license: 'Public domain',
    licenseUrl: null,
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Demo_PD.png',
};

test(
    'every demo page link opens its view, as a card with title and description',
    { timeout: 180_000 },
    async () => {
        const server = createServer();
        server.listen(0, '127.0.0.1');
        await once(server, 'listening');
        const address = server.address();
        assert.ok(address && typeof address !== 'string');
        const port = address.port;
        await new Promise<void>((resolve, reject) =>
            server.close((error) => (error ? reject(error) : resolve())),
        );
        const artwork = mkdtempSync(join(tmpdir(), 'discfolio-demo-page-'));
        mkdirSync(join(artwork, 'artist'));
        const [cc0ArtistId, publicDomainArtistId] = previewArtists
            .map((artist) => artist.id)
            .filter(
                (id) =>
                    !demoPageArtistIds.includes(id) &&
                    id !== failedImageArtist.id &&
                    id !== unreadableItemArtist.id,
            );
        assert.ok(cc0ArtistId && publicDomainArtistId);
        for (const [id, image] of [
            ...demoPageArtistIds.map((id) => [id, storedImage] as const),
            [cc0ArtistId, cc0Image] as const,
            [publicDomainArtistId, publicDomainImage] as const,
        ])
            writeFileSync(
                join(artwork, 'artist', `${id}.json`),
                JSON.stringify(image),
            );
        const base = `http://127.0.0.1:${port}`;
        const child = spawn(process.execPath, ['scripts/demo-mode.mjs'], {
            windowsHide: true,
            cwd: process.cwd(),
            env: {
                ...process.env,
                PORT: String(port),
                NEXT_TELEMETRY_DISABLED: '1',
                DISCFOLIO_NEXT_DIST_DIR: 'demo-page',
                DISCFOLIO_DEMO_ARTWORK_DIR: artwork,
                DISCFOLIO_DEMO_ARTWORK_DOWNLOAD: '0',
            },
            stdio: ['ignore', 'pipe', 'pipe'],
        });
        let logs = '';
        child.stdout.on('data', (data: Buffer) => {
            logs += data.toString();
        });
        child.stderr.on('data', (data: Buffer) => {
            logs += data.toString();
        });
        let browser;
        try {
            await waitForServer(`${base}/demo`, child, { logs: () => logs });
            browser = await chromium.launch();
            const page = await browser.newPage();
            await page.route('**/*', (route) =>
                new URL(route.request().url()).origin === base
                    ? route.continue()
                    : route.abort(),
            );
            await page.goto(`${base}/demo`);
            const sections = page.getByRole('region');
            assert.deepEqual(
                await sections.getByRole('heading').allTextContents(),
                [
                    'Collection views',
                    'Search and artist views',
                    'Developer tools',
                ],
            );
            const cards = page.locator('[data-slot="demo-card"]');
            const hrefs = await cards
                .getByRole('link')
                .evaluateAll((links) =>
                    links.map((link) => link.getAttribute('href')),
                );
            assert.equal(hrefs.length, 22);
            assert.ok(hrefs.includes('/'));
            assert.ok(hrefs.includes('/wishlist'));
            assert.ok(hrefs.includes('/gallery'));
            assert.ok(hrefs.includes('/search?q=RAYE'));
            assert.ok(hrefs.includes('/search?q=Tom%20Misch'));
            assert.ok(hrefs.includes('/search?q=F+Gregory+Holland'));
            assert.equal(
                hrefs.filter((h) => h?.startsWith('/albums/')).length,
                11,
            );
            assert.equal(
                hrefs.filter((h) => h?.startsWith('/artists/')).length,
                4,
            );
            // Each card has a title link and a separate description.
            for (const card of await cards.all()) {
                const link = card.getByRole('link');
                const title = (await link.innerText()).trim();
                const description = card.locator(
                    '[data-slot="demo-card-description"]',
                );
                assert.equal(await description.count(), 1, title);
                assert.ok((await description.innerText()).trim().length > 10);
            }
            for (const href of hrefs) {
                const response = await page.goto(`${base}${href}`);
                assert.ok(response?.ok(), String(href));
            }
            // The Artist page's image comes from the mock services.
            const artistHref = hrefs.find((h) => h?.startsWith('/artists/'));
            await page.goto(`${base}${artistHref}`);
            const portrait = page
                .getByRole('figure')
                .filter({ hasText: storedImage.credit });
            await portrait.waitFor();
            assert.equal(
                await portrait
                    .getByRole('link', { name: 'Wikimedia Commons' })
                    .getAttribute('href'),
                storedImage.sourceUrl,
            );
            // So does the description, with its credit.
            const details = page.getByRole('region', {
                name: 'Artist details',
            });
            const [described] = previewArtistDescriptions;
            assert.ok(described);
            await details.getByRole('button', { name: 'Read more' }).waitFor();
            assert.deepEqual(
                await details
                    .locator('[data-shortened]')
                    .getByRole('paragraph')
                    .allTextContents(),
                described.text.split('\n'),
            );
            assert.equal(
                await details
                    .getByRole('link', { name: 'Wikipedia', exact: true })
                    .getAttribute('href'),
                described.url,
            );
            await page.goto(`${base}/demo`);
            await page
                .getByRole('link', { name: 'Artist without a description' })
                .click();
            await details.getByRole('heading').waitFor();
            await details
                .locator('[data-slot="skeleton"]')
                .first()
                .waitFor({ state: 'detached' });
            assert.equal(
                await details
                    .locator('[data-slot="artist-description"]')
                    .count(),
                0,
            );
            // The other Artist's image fails, and so does a retry.
            await page.goto(`${base}/demo`);
            await page
                .getByRole('link', { name: 'Artist image that fails to load' })
                .click();
            await page.waitForURL(`${base}/artists/${failedImageArtist.id}`);
            const failure = page.getByText('Artist image could not be loaded.');
            await failure.waitFor();
            const retried = page.waitForResponse((response) =>
                response
                    .url()
                    .endsWith(`/api/artists/${failedImageArtist.id}/image`),
            );
            await page
                .getByRole('button', { name: 'Retry Artist image' })
                .click();
            assert.equal((await retried).status(), 503);
            await failure.waitFor();
            // The mock catalog sends an item that cannot be read.
            for (const [link, texts] of [
                [
                    'Search with unreadable results',
                    [
                        'Some artists from MusicBrainz could not be read.',
                        'Some albums from MusicBrainz could not be read.',
                    ],
                ],
                [
                    'Discography with an unreadable Album',
                    [
                        'Discography loaded. Some albums from MusicBrainz could not be read.',
                    ],
                ],
            ] as const) {
                await page.goto(`${base}/demo`);
                await page.getByRole('link', { name: link }).click();
                for (const text of texts)
                    await page.getByText(text, { exact: true }).waitFor();
            }
            // CC0 and public-domain captions show only the parts there are.
            for (const [id, image, caption] of [
                [
                    cc0ArtistId,
                    cc0Image,
                    'Demo dedicator · Wikimedia Commons · CC0',
                ],
                [
                    publicDomainArtistId,
                    publicDomainImage,
                    'Wikimedia Commons · Public domain',
                ],
            ] as const) {
                await page.goto(`${base}/artists/${id}`);
                const figure = page.getByRole('figure');
                await figure.waitFor();
                assert.equal((await figure.innerText()).trim(), caption);
                assert.deepEqual(
                    await figure
                        .getByRole('link')
                        .evaluateAll((links) =>
                            links.map((link) => link.getAttribute('href')),
                        ),
                    image.licenseUrl
                        ? [image.sourceUrl, image.licenseUrl]
                        : [image.sourceUrl],
                );
            }
        } catch (error) {
            throw new Error(`${String(error)}\n${logs}`, { cause: error });
        } finally {
            await browser?.close();
            if (child.exitCode === null && child.signalCode === null)
                child.kill('SIGTERM');
            await once(child, 'exit').catch(() => undefined);
            rmSync(artwork, { recursive: true, force: true });
        }
    },
);
