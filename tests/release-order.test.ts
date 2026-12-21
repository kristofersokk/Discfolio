import assert from 'node:assert/strict';
import { test } from 'node:test';
import { filterAndSortReleases } from '@/library/release-order';
import {
    releaseDiscSummary,
    releaseFormatSummary,
    releaseFormatTextDetails,
} from '@/library/release-presentation';
import { releaseRegionName } from '@/library/release-region';
import type { CatalogRelease } from '@/library/schemas';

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
        discs: null,
        trackCount: null,
        packaging: null,
        disambiguation: null,
        barcode: null,
        labels: null,
        releaseEvents: null,
        quality: null,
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

test('release format details preserve source descriptions and separate packaging', () => {
    const descriptions = [
        'Vinyl, 2xLP, Reissue, Gatefold Sleeve',
        'CD, Album, Digipak',
    ];

    assert.deepEqual(releaseFormatTextDetails(descriptions), {
        descriptions,
        packaging: ['Gatefold Sleeve', 'Digipak'],
    });
});

test('release format details suggest no Editions from format descriptors', () => {
    const descriptions = [
        'Vinyl, LP, Deluxe Edition, Limited Edition, Anniversary Edition',
    ];

    assert.deepEqual(releaseFormatTextDetails(descriptions), {
        descriptions,
        packaging: [],
    });
});

test('Release cards summarize discs, their formats and the total track count', () => {
    const disc = (format: string | null, trackCount: number | null = 9) => ({
        position: null,
        format,
        title: null,
        trackCount,
    });
    const summary = (
        discs: CatalogRelease['discs'],
        trackCount: number | null = null,
    ) =>
        releaseDiscSummary({
            ...release('9', 'Hope', null, null),
            discs,
            trackCount,
        });

    assert.equal(
        summary([disc('12" Vinyl', 8), disc('12" Vinyl')], 17),
        '2 discs: 2× 12" Vinyl · 17 tracks',
    );
    assert.equal(summary([disc('CD', 17)], 17), '1 disc: CD · 17 tracks');
    assert.equal(
        summary([disc('CD'), disc('DVD', null)]),
        '2 discs: CD + DVD · Track count unknown',
    );
    assert.equal(
        summary([disc('CD'), disc('CD'), disc('Blu-ray'), disc(null)], 30),
        '4 discs: 2× CD + Blu-ray + Unknown format · 30 tracks',
    );
    assert.equal(summary([disc('CD', 1)], 1), '1 disc: CD · 1 track');
    assert.equal(summary(null), 'Discs and tracks unknown');
});
