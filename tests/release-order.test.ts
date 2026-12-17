import assert from 'node:assert/strict';
import { test } from 'node:test';
import { filterAndSortReleases } from '../src/library/release-order.ts';
import type { CatalogRelease } from '../src/library/schemas.ts';

function release(
    id: string,
    title: string,
    date: string | null,
    country: string | null,
    formats: CatalogRelease['formats'] = ['vinyl'],
): CatalogRelease {
    return {
        id: `00000000-0000-4000-8000-${id.padStart(12, '0')}`,
        title,
        status: 'Official',
        date,
        country,
        formats,
        uncertain: false,
        editionId: null,
        standard: true,
        vinylSizes: [],
        vinylCount: null,
        lpCount: null,
        mediaKnown: false,
        classifications: [],
    };
}

const releases = [
    release('1', 'Quiet Night', '2022-01-03', 'GB'),
    release('2', 'Blue Hour', '2024', 'US', ['cd']),
    release('3', 'Quiet Night', null, 'Japan', []),
];

test('release browsing defaults to newest dates and keeps unknown dates last', () => {
    assert.deepEqual(
        filterAndSortReleases(releases, {
            format: 'all',
            query: '',
            sort: 'date',
        }).map(({ id }) => id),
        [
            '00000000-0000-4000-8000-000000000002',
            '00000000-0000-4000-8000-000000000001',
            '00000000-0000-4000-8000-000000000003',
        ],
    );
});

test('release filters match title, country, or date and sort titles alphabetically', () => {
    assert.deepEqual(
        filterAndSortReleases(releases, {
            format: 'all',
            query: 'quiet',
            sort: 'title',
        }).map(({ title }) => title),
        ['Quiet Night', 'Quiet Night'],
    );
    assert.equal(
        filterAndSortReleases(releases, {
            format: 'all',
            query: 'japan',
            sort: 'date',
        })[0]?.id,
        '00000000-0000-4000-8000-000000000003',
    );
    assert.equal(
        filterAndSortReleases(releases, {
            format: 'all',
            query: '2024',
            sort: 'date',
        })[0]?.title,
        'Blue Hour',
    );
    assert.equal(
        filterAndSortReleases(releases, {
            format: 'unknown',
            query: '',
            sort: 'date',
        }).length,
        1,
    );
});
