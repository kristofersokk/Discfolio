import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
    filterReleases,
    releaseFilterValues,
    releasesDiffer,
    type ReleaseFilters,
} from '@/library/release-filters';
import type { CatalogRelease } from '@/library/schemas';

function release(
    number: number,
    details: Partial<CatalogRelease> = {},
): CatalogRelease {
    return {
        id: `00000000-0000-4000-8000-${String(number).padStart(12, '0')}`,
        title: `Release ${number}`,
        status: 'Official',
        date: null,
        country: null,
        formats: ['vinyl'],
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
        ...details,
    };
}

const discs = (...formats: (string | null)[]): CatalogRelease['discs'] =>
    formats.map((format) => ({
        position: null,
        format,
        title: null,
        trackCount: 9,
    }));

const countries = (...codes: string[]) => ({
    country: codes[0] ?? null,
    releaseEvents: codes.map((country) => ({ country, date: null })),
});

/** The values of a filter with their counts, such as "Japan 2". */
const values = (...args: Parameters<typeof releaseFilterValues>): string[] =>
    releaseFilterValues(...args).map(({ label, count }) => `${label} ${count}`);

/** The numbers of the Releases that are left, in their order. */
const left = (
    releases: CatalogRelease[],
    filters: ReleaseFilters,
    format: Parameters<typeof filterReleases>[1]['format'] = 'all',
) =>
    filterReleases(releases, { format, filters }).map(({ title }) =>
        Number(title.replace('Release ', '')),
    );

test('Releases are newest first, and those without a valid date last', () => {
    const releases = [
        release(1, { date: '2022-01-03' }),
        release(2),
        release(3, { date: '2024' }),
        release(4, { date: '2021-02-29' }),
        release(5, { date: '2022-01' }),
    ];
    assert.deepEqual(left(releases, {}), [3, 1, 5, 2, 4]);
});

test('the Format tab and every filter have to match, and one value of each filter is enough', () => {
    const releases = [
        release(1, { packaging: 'Jewel Case', trackCount: 10 }),
        release(2, { packaging: 'Digipak', trackCount: 10 }),
        release(3, { packaging: 'Jewel Case', trackCount: 12 }),
        release(4, { packaging: 'Jewel Case', trackCount: 10, formats: [] }),
        release(5, { packaging: 'Box', trackCount: 10, formats: ['cd'] }),
    ];
    assert.deepEqual(left(releases, { packaging: ['Jewel Case'] }), [1, 3, 4]);
    assert.deepEqual(
        left(releases, { packaging: ['Jewel Case', 'Digipak'] }),
        [1, 2, 3, 4],
    );
    const both = {
        packaging: ['Jewel Case', 'Digipak'],
        tracks: ['10 tracks'],
    };
    assert.deepEqual(left(releases, both), [1, 2, 4]);
    assert.deepEqual(left(releases, both, 'vinyl'), [1, 2]);
    assert.deepEqual(left(releases, both, 'unknown'), [4]);
    assert.deepEqual(left(releases, both, 'cd'), []);
    // A filter without a chosen value filters nothing.
    assert.deepEqual(left(releases, { packaging: [] }), [1, 2, 3, 4, 5]);
});

test('unknown details stay apart from no Packaging and from digital Releases', () => {
    const releases = [
        release(1, { packaging: 'None', discs: discs('Digital Media') }),
        release(2),
        release(3, { packaging: 'Box', discs: discs('CD', 'CD') }),
        release(4, { packaging: 'None', discs: discs('CD') }),
        release(5, { discs: [] }),
    ];
    assert.deepEqual(values('packaging', releases), [
        'Box 1',
        'No packaging 2',
        'Unknown 2',
    ]);
    assert.deepEqual(values('discs', releases), [
        '1 disc 1',
        '2 discs 1',
        'Digital (no disc count) 1',
        'Unknown 2',
    ]);
    assert.deepEqual(left(releases, { packaging: ['No packaging'] }), [1, 4]);
    assert.deepEqual(left(releases, { packaging: ['Unknown'] }), [2, 5]);
    assert.deepEqual(
        left(releases, { discs: ['Digital (no disc count)'] }),
        [1],
    );
    assert.deepEqual(left(releases, { discs: ['Unknown'] }), [2, 5]);
});

test('a Release of several countries is found under each of them', () => {
    const releases = [
        release(1, countries('GB', 'JP', 'XE')),
        release(2, countries('JP')),
        release(3, countries('XW', 'QQ')),
        release(4),
    ];
    assert.deepEqual(values('country', releases), [
        'Japan 2',
        'Europe 1',
        'QQ 1',
        'United Kingdom 1',
        'Worldwide 1',
        'Unknown 1',
    ]);
    assert.deepEqual(left(releases, { country: ['Japan'] }), [1, 2]);
    assert.deepEqual(left(releases, { country: ['Europe'] }), [1]);
    assert.deepEqual(left(releases, { country: ['QQ', 'Unknown'] }), [3, 4]);
});

test('the values of a filter are most common first, then by name or number', () => {
    const releases = [12, 9, 1, 12, 100, 9, 12, 20]
        .map((trackCount, index) => release(index, { trackCount }))
        .concat([8, 9, 10, 11].map((number) => release(number)));
    assert.deepEqual(values('tracks', releases), [
        '12 tracks 3',
        '9 tracks 2',
        '1 track 1',
        '20 tracks 1',
        '100 tracks 1',
        // Last, although it is the most common one.
        'Unknown 4',
    ]);
    // A chosen value that no Release has any more can still be let go.
    assert.deepEqual(values('tracks', releases.slice(0, 2), ['7 tracks']), [
        '9 tracks 1',
        '12 tracks 1',
        '7 tracks 0',
    ]);
});

test('Releases differ in a detail when one of its values leaves some of them out', () => {
    const same = [
        release(1, { packaging: 'Box', ...countries('GB', 'JP') }),
        release(2, { packaging: 'Box', ...countries('JP', 'GB') }),
    ];
    for (const kind of ['packaging', 'discs', 'tracks', 'country'] as const) {
        assert.equal(releasesDiffer(kind, same), false, kind);
        assert.equal(releasesDiffer(kind, []), false, kind);
    }
    assert.equal(releasesDiffer('packaging', [...same, release(3)]), true);
    assert.equal(
        releasesDiffer('country', [...same, release(3, countries('GB'))]),
        true,
    );
});
