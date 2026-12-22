import assert from 'node:assert/strict';
import { test } from 'node:test';
import { filterAndSortReleases } from '@/library/release-order';
import {
    releaseDetailChips,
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
        editionMoved: false,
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

/** A Release card's chips as their labels, unknown ones marked with `?`. */
function chipLabels(release: CatalogRelease): string[] {
    return releaseDetailChips(release).map(({ label, known }) =>
        known ? label : `? ${label}`,
    );
}

test('Release card chips distinguish sourced LP counts and deduplicate classifications', () => {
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
    const unknownDetails = [
        '? Discs unknown',
        '? Tracks unknown',
        '? Packaging unknown',
    ];
    const withFormat = (format: string) => [
        unknownDetails[0],
        format,
        ...unknownDetails.slice(1),
        'Album',
        'EP',
    ];
    assert.deepEqual(chipLabels(item), withFormat('12-inch vinyl (2LP)'));
    item.lpCount = null;
    assert.deepEqual(chipLabels(item), withFormat('12-inch vinyl (2 records)'));
    item.mediaKnown = false;
    assert.deepEqual(chipLabels(item), withFormat('12-inch vinyl'));
    item.formats = [];
    assert.deepEqual(
        chipLabels(item),
        withFormat('? Released formats unknown'),
    );
});

test('Album-group classifications precede distinct Release classifications', () => {
    const item = release('5', 'Pressing', null, null, ['cd']);
    item.classifications = [
        { name: 'Single', appliesTo: 'release' },
        { name: 'Album', appliesTo: 'album-group' },
        { name: 'Single', appliesTo: 'album-group' },
    ];
    assert.deepEqual(chipLabels(item).slice(-2), ['Album', 'Single']);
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

test('Release card chips show the disc count, disc formats, tracks and Packaging, or name them unknown', () => {
    const disc = (format: string | null, trackCount: number | null = 9) => ({
        position: null,
        format,
        title: null,
        trackCount,
    });
    const chips = (
        discs: CatalogRelease['discs'],
        trackCount: number | null = null,
        details: Partial<CatalogRelease> = {},
    ) =>
        chipLabels({
            ...release('9', 'Hope', null, null),
            discs,
            trackCount,
            ...details,
        });

    // The disc formats stand for the released formats, and vinyl counts
    // they do not show keep their own chip.
    assert.deepEqual(
        chips([disc('12" Vinyl', 8), disc('12" Vinyl')], 17, {
            packaging: 'Gatefold Cover',
            vinylSizes: ['12-inch'],
            vinylCount: 2,
            lpCount: 1,
            mediaKnown: true,
        }),
        [
            '2 discs',
            '2× 12" Vinyl',
            '1LP, 1 other vinyl record',
            '17 tracks',
            'Gatefold Cover',
        ],
    );
    assert.deepEqual(chips([disc('CD', 1)], 1, { formats: ['cd'] }), [
        '1 disc',
        'CD',
        '1 track',
        '? Packaging unknown',
    ]);
    assert.deepEqual(chips([disc('CD'), disc('DVD', null)]).slice(0, 3), [
        '2 discs',
        'CD + DVD',
        '? Tracks unknown',
    ]);
    assert.equal(
        chips([disc('CD'), disc('CD'), disc('Blu-ray'), disc(null)], 30, {
            formats: [],
        })[1],
        '2× CD + Blu-ray + Unknown format',
    );
    // Formats Discfolio does not collect still show per disc.
    assert.deepEqual(chips([disc('SACD')], 9, { formats: [] }).slice(0, 3), [
        '1 disc',
        'SACD',
        '? Released formats unknown',
    ]);
    // A disc of unknown format gives way to the known released formats.
    assert.equal(
        chips([disc(null)], null, { formats: ['cassette'] })[1],
        'Cassette',
    );
    // Without discs, the released formats show.
    assert.deepEqual(chips(null).slice(0, 2), ['? Discs unknown', 'Vinyl']);
    // Packaging named in a format description stands in for a missing one.
    assert.equal(
        chips(null, null, {
            formatDescriptions: ['Vinyl, LP, Album, Gatefold'],
        })[3],
        'Gatefold',
    );
});
