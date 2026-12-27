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
            const note =
                'Kept for your Copy: its Releases are no longer listed.';
            await card('Standard edition').getByText(note).waitFor();
            assert.equal(
                await card('Standard edition').getByText('No Releases').count(),
                1,
            );
            assert.equal(
                await card('Unknown edition')
                    .getByText('no longer listed')
                    .count(),
                0,
            );
            assert.equal(
                await card('Unknown edition').getByText('Vinyl').count(),
                1,
            );
        }),
);
