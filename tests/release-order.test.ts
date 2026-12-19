import assert from 'node:assert/strict';
import { test } from 'node:test';
import { filterAndSortReleases } from '../src/library/release-order.ts';
import {
    releaseFormatSummary,
    releaseFormatTextDetails,
} from '../src/library/release-presentation.ts';
import { releaseRegionName } from '../src/library/release-region.ts';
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
        formatDescriptions: [],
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

test('region filters accept Europe and Worldwide names and their original codes', () => {
    const regions = [
        release('4', 'First', null, 'XE'),
        release('5', 'Second', null, 'XW'),
        release('6', 'Third', null, 'ZZ'),
    ];
    for (const [query, title] of [
        ['europe', 'First'],
        ['xe', 'First'],
        ['worldwide', 'Second'],
        ['xw', 'Second'],
        ['zz', 'Third'],
    ] as const) {
        assert.deepEqual(
            filterAndSortReleases(regions, {
                format: 'all',
                query,
                sort: 'title',
            }).map((item) => item.title),
            [title],
        );
    }
});

test('known regions are named while unknown region codes remain visible', () => {
    assert.equal(releaseRegionName('XE'), 'Europe');
    assert.equal(releaseRegionName('XW'), 'Worldwide');
    assert.equal(releaseRegionName('ZZ'), 'ZZ');
    assert.equal(releaseRegionName(null), null);
});

test('release format summaries distinguish sourced LP counts and deduplicate classifications', () => {
    const item = release('4', 'Pressing', null, 'XE');
    item.vinylSizes = ['12-inch'];
    item.vinylCount = 2;
    item.lpCount = 2;
    item.mediaKnown = true;
    item.classifications = [
        { name: 'Album', appliesTo: 'release' },
        { name: 'Album', appliesTo: 'album-group' },
        { name: 'EP', appliesTo: 'album-group' },
    ];
    assert.equal(
        releaseFormatSummary(item),
        '12-inch vinyl (2LP) · Album · EP',
    );
    item.lpCount = null;
    assert.equal(
        releaseFormatSummary(item),
        '12-inch vinyl (2 records) · Album · EP',
    );
    item.mediaKnown = false;
    assert.equal(releaseFormatSummary(item), '12-inch vinyl · Album · EP');
});

test('Album-group classifications precede distinct Release classifications', () => {
    const item = release('5', 'Pressing', null, null, ['cd']);
    item.classifications = [
        { name: 'Single', appliesTo: 'release' },
        { name: 'Album', appliesTo: 'album-group' },
        { name: 'Single', appliesTo: 'album-group' },
    ];
    assert.equal(releaseFormatSummary(item), 'CD · Album · Single');
});

test('release format details preserve source descriptions and separate packaging from Edition suggestions', () => {
    const descriptions = [
        'Vinyl, LP, Album, Limited Edition, Gatefold',
        'CD, Album, Deluxe Edition',
    ];

    assert.deepEqual(releaseFormatTextDetails(descriptions), {
        descriptions,
        packaging: ['Gatefold'],
        editionSuggestions: ['Limited Edition', 'Deluxe Edition'],
    });
});

test('release format details do not mistake media formats or packaging for Editions', () => {
    assert.deepEqual(
        releaseFormatTextDetails([
            'Vinyl, 2xLP, Reissue, Gatefold Sleeve',
            'CD, Album',
        ]),
        {
            descriptions: [
                'Vinyl, 2xLP, Reissue, Gatefold Sleeve',
                'CD, Album',
            ],
            packaging: ['Gatefold Sleeve'],
            editionSuggestions: [],
        },
    );
});

test('release format details suggest every Edition descriptor in original source text', () => {
    const descriptions = [
        'Vinyl, LP, Deluxe Edition, Limited Edition, Anniversary Edition',
    ];

    assert.deepEqual(releaseFormatTextDetails(descriptions), {
        descriptions,
        packaging: [],
        editionSuggestions: [
            'Deluxe Edition',
            'Limited Edition',
            'Anniversary Edition',
        ],
    });
});
