import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { test } from 'node:test';
import { chromium, type Locator } from 'playwright';
import { seedDemoDatabase } from '@/demo-mode/seed';

// A demo Library Album whose Releases fall into three Editions.
const noJacketRequired = '86b4651b-a6ea-3ac2-ba99-dcac079938d2';

test(
    'the Releases list groups Releases under collapsible Edition headers',
    { timeout: 180_000 },
    async () => {
        const directory = mkdtempSync(
            join(process.cwd(), '.scratch', 'releases-list-browser-'),
        );
        const configDirectory = join(directory, 'config');
        await seedDemoDatabase(configDirectory);
        const portServer = createServer();
        portServer.listen(0, '127.0.0.1');
        await once(portServer, 'listening');
        const address = portServer.address();
        assert.ok(address && typeof address !== 'string');
        const port = address.port;
        await new Promise<void>((resolve, reject) =>
            portServer.close((error) => (error ? reject(error) : resolve())),
        );
        const fontMock = join(directory, 'font.cjs');
        writeFileSync(
            fontMock,
            `module.exports = new Proxy({}, { get: () => "@font-face { font-family: 'Inter'; src: url(https://example.invalid/inter.woff2) format('woff2'); }" });`,
        );
        const child = spawn(
            process.execPath,
            [join(process.cwd(), 'scripts', 'browser-test-server.mjs')],
            {
                cwd: process.cwd(),
                env: {
                    ...process.env,
                    PORT: String(port),
                    DISCFOLIO_CONFIG_DIR: configDirectory,
                    DISCFOLIO_MUSICBRAINZ_URL: 'http://127.0.0.1:1/',
                    DISCFOLIO_ARTWORK_URL: 'http://127.0.0.1:1/',
                    NEXT_FONT_GOOGLE_MOCKED_RESPONSES: fontMock,
                    NEXT_TELEMETRY_DISABLED: '1',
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
            const base = `http://127.0.0.1:${port}`;
            const deadline = Date.now() + 90_000;
            while (true) {
                if (child.exitCode !== null) throw new Error(logs);
                try {
                    if ((await fetch(base)).ok) break;
                } catch {}
                if (Date.now() > deadline)
                    throw new Error(`Server did not start: ${logs}`);
                await new Promise((resolve) => setTimeout(resolve, 250));
            }
            browser = await chromium.launch({
                env: { ...process.env, TEMP: directory, TMP: directory },
            });
            const page = await browser.newPage();
            await page.route('**/*', (route) =>
                new URL(route.request().url()).origin === base
                    ? route.continue()
                    : route.abort(),
            );
            await page.goto(`${base}/albums/${noJacketRequired}`);
            const releases = page.getByRole('region', {
                name: 'Releases',
                exact: true,
            });
            const group = (name: string) =>
                releases.getByRole('region', { name, exact: true });
            const toggle = (name: string) =>
                group(name).getByRole('button', { name, exact: true });
            const rows = (name: string) =>
                group(name)
                    .getByRole('list', { name: `${name} Releases` })
                    .locator(':scope > [role="listitem"]');
            const dates = (rowList: Locator) =>
                rowList
                    .locator('time')
                    .evaluateAll((times) =>
                        times.map((time) => [
                            time.textContent,
                            time.getAttribute('datetime'),
                        ]),
                    );
            const headers = () =>
                releases.getByRole('heading', { level: 3 }).allTextContents();
            /** Waits until the Edition headers are the expected ones. */
            const expectHeaders = async (expected: string[]) => {
                const until = Date.now() + 10_000;
                while (true) {
                    const actual = await headers();
                    if (
                        JSON.stringify(actual) === JSON.stringify(expected) ||
                        Date.now() > until
                    ) {
                        assert.deepEqual(actual, expected);
                        return;
                    }
                    await page.waitForTimeout(100);
                }
            };
            await toggle('Standard edition').waitFor();

            // Edition headers in Edition order, with track count and Formats.
            await expectHeaders([
                'Standard edition',
                'Deluxe edition',
                'Expanded edition (+1 track)',
            ]);
            const standardDetails = await toggle('Standard edition')
                .getAttribute('aria-describedby')
                .then((id) => page.locator(`[id="${id}"]`).innerText());
            assert.match(standardDetails, /10 tracks/u);
            assert.match(standardDetails, /Vinyl\/LP/u);
            assert.match(standardDetails, /4 Releases/u);
            assert.equal(await rows('Standard edition').count(), 4);
            assert.equal(await rows('Deluxe edition').count(), 2);

            // No Edition chip in grouped rows: the header names the Edition.
            assert.equal(await releases.getByText(/^Edition: /u).count(), 0);

            // Dates show the year, or month and year where a year repeats
            // in the group; a year-only date stays a year.
            assert.deepEqual(await dates(rows('Standard edition')), [
                ['2020', '2020-10-09'],
                ['2016', '2016-04-15'],
                ['Jan 1985', '1985-01-25'],
                ['1985', '1985'],
            ]);
            assert.deepEqual(await dates(rows('Deluxe edition')), [
                ['Apr 2016', '2016-04-15'],
                ['Apr 2016', '2016-04-15'],
            ]);

            // A badge that only repeats the Edition name is left out.
            await rows('Standard edition')
                .getByText('limited edition, reissue, remastered, 180g', {
                    exact: true,
                })
                .waitFor();
            assert.equal(
                await group('Deluxe edition')
                    .getByText('deluxe edition', { exact: true })
                    .count(),
                0,
            );

            // The header stays in view while its Releases scroll past.
            assert.equal(
                await toggle('Standard edition').evaluate(
                    (element) =>
                        getComputedStyle(
                            element.closest('.release-group-header')!,
                        ).position,
                ),
                'sticky',
            );

            // Groups collapse and expand with the keyboard, and Tab moves on
            // from the header to the first Release.
            await toggle('Deluxe edition').focus();
            await page.keyboard.press('Enter');
            assert.equal(
                await toggle('Deluxe edition').getAttribute('aria-expanded'),
                'false',
            );
            assert.equal(await rows('Deluxe edition').count(), 0);
            await page.keyboard.press('Space');
            assert.equal(
                await toggle('Deluxe edition').getAttribute('aria-expanded'),
                'true',
            );
            await page.keyboard.press('Tab');
            assert.equal(
                await page.evaluate(() =>
                    document.activeElement?.getAttribute('aria-label'),
                ),
                'Release actions for No Jacket Required',
            );
            assert.equal(
                await page.evaluate(
                    () =>
                        document.activeElement?.closest('[role="list"]')
                            ?.ariaLabel,
                ),
                'Deluxe edition Releases',
            );

            // The format selector filters the grouped list.
            const formats = releases.getByRole('tablist', {
                name: 'Release formats',
            });
            await formats.getByRole('tab', { name: 'CD', exact: true }).click();
            await expectHeaders([
                'Deluxe edition',
                'Expanded edition (+1 track)',
            ]);
            // Search and sort work with it.
            const search = releases.getByRole('searchbox', {
                name: 'Filter Releases',
            });
            await search.fill('1985');
            await expectHeaders(['Expanded edition (+1 track)']);
            await search.fill('');
            await releases
                .getByRole('combobox', { name: 'Sort Releases' })
                .selectOption('title');
            await expectHeaders([
                'Deluxe edition',
                'Expanded edition (+1 track)',
            ]);

            // An empty result names the filter that hid everything.
            await formats
                .getByRole('tab', { name: 'Cassette', exact: true })
                .click();
            await releases
                .getByRole('status')
                .filter({ hasText: 'No Cassette Releases.' })
                .waitFor();
            await formats
                .getByRole('tab', { name: 'All', exact: true })
                .click();
            await search.fill('zzz');
            await releases
                .getByRole('status')
                .filter({ hasText: 'No Releases match “zzz”.' })
                .waitFor();
            await formats.getByRole('tab', { name: 'CD', exact: true }).click();
            await releases
                .getByRole('status')
                .filter({ hasText: 'No CD Releases match “zzz”.' })
                .waitFor();
            await expectHeaders([]);
        } catch (error) {
            throw new Error(`${String(error)}\n${logs}`, { cause: error });
        } finally {
            await browser?.close();
            child.kill();
            if (child.exitCode === null) await once(child, 'exit');
            rmSync(directory, { recursive: true, force: true });
        }
    },
);
