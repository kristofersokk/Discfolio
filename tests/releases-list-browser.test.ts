import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Locator } from 'playwright';
import { withDemoApp } from './support/demo-app';

// A demo Library Album whose Releases fall into three Editions.
const noJacketRequired = '86b4651b-a6ea-3ac2-ba99-dcac079938d2';

test(
    'the Releases list groups Releases under collapsible Edition headers',
    { timeout: 180_000 },
    () =>
        withDemoApp('releases-list-browser', async (base, page) => {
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
            // The first Release's first control is its Library button.
            assert.equal(
                await page.evaluate(() => document.activeElement?.textContent),
                'Library',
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
        }),
);
