import assert from 'node:assert/strict';
import { test } from 'node:test';
import { unlistedRelease } from '@/demo-mode/fixtures';
import { withDemoApp } from './support/demo-app.ts';

test(
    'an Edition kept by a Copy of a Release that is no longer listed says so on its card',
    { timeout: 180_000 },
    () =>
        withDemoApp('unlisted-edition-browser', async (base, page) => {
            await page.goto(`${base}/albums/${unlistedRelease.albumId}`);
            const card = (name: string) =>
                page
                    .getByRole('region', { name: 'Editions', exact: true })
                    .getByRole('article')
                    .filter({ has: page.getByRole('heading', { name }) });
            const note = 'Its Releases are no longer listed.';
            await card('Standard edition').getByText(note).waitFor();
            // The note takes the place of the Formats line.
            assert.equal(
                await card('Standard edition').getByText('No Releases').count(),
                0,
            );
            assert.equal(
                await card('Unknown edition').getByText(note).count(),
                0,
            );
            assert.equal(
                await card('Unknown edition').getByText('Vinyl').count(),
                1,
            );
        }),
);
