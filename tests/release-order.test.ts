import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
    releaseDetailChips,
    releaseDiscCount,
} from '@/library/release-presentation';
import {
    countryName,
    releaseCountryNames,
    releaseRegionName,
} from '@/library/release-region';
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

test('known regions are named while unknown region codes remain visible', () => {
    assert.equal(releaseRegionName('XE'), 'Europe');
    assert.equal(releaseRegionName('XW'), 'Worldwide');
    assert.equal(releaseRegionName('ZZ'), 'ZZ');
    assert.equal(releaseRegionName(null), null);
});

test('a Release names each of its countries once, its own first', () => {
    const names = (
        country: string | null,
        events: (string | null)[] | null = null,
    ) =>
        releaseCountryNames({
            country,
            releaseEvents:
                events?.map((code) => ({ country: code, date: null })) ?? null,
        });
    assert.deepEqual(names('GB'), ['United Kingdom']);
    assert.deepEqual(names('XE', ['XE']), ['Europe']);
    assert.deepEqual(names('GB', ['AU', 'GB', null, 'XW', 'AU']), [
        'United Kingdom',
        'Australia',
        'Worldwide',
    ]);
    assert.deepEqual(names(null, ['JP', 'US']), ['Japan', 'United States']);
    // A code without a name stays as it is.
    assert.deepEqual(names('QQ', ['QQ', '??']), ['QQ', '??']);
    assert.deepEqual(names(null), []);
    assert.deepEqual(names(null, [null]), []);
});

test('a country that no longer exists keeps its own name, not that of a successor', () => {
    assert.deepEqual(['SU', 'YU', 'CS', 'XC', 'XG', 'AN'].map(countryName), [
        'Soviet Union',
        'Yugoslavia',
        'Serbia & Montenegro',
        'Czechoslovakia',
        'East Germany',
        'Netherlands Antilles',
    ]);
});

test('a country that Node and browsers name differently has one name', () => {
    assert.deepEqual(['HK', 'MO', 'PS', 'FK'].map(countryName), [
        'Hong Kong',
        'Macao',
        'Palestine',
        'Falkland Islands',
    ]);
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
        { name: 'Album' },
        { name: 'Album' },
        { name: 'EP' },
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
});

test('a Release whose Discs are all digital has no disc count and names its format once', () => {
    const digital = (
        formats: (string | null)[] | null,
        released: CatalogRelease['formats'] = ['digital'],
    ): CatalogRelease => ({
        ...release('11', 'Hope', null, null, released),
        discs:
            formats?.map((format) => ({
                position: null,
                format,
                title: null,
                trackCount: 9,
            })) ?? null,
    });
    const shown = (item: CatalogRelease) => chipLabels(item).slice(0, 2);

    for (const discs of [
        ['Digital Media'],
        ['Digital Media', 'Digital Media'],
    ]) {
        assert.equal(releaseDiscCount(digital(discs)), 'digital');
        assert.deepEqual(shown(digital(discs)), [
            'Digital Media',
            '? Tracks unknown',
        ]);
    }

    // Every other Release keeps its count.
    const mixed = digital(['CD', 'Digital Media'], ['cd', 'digital']);
    assert.equal(releaseDiscCount(mixed), 2);
    assert.deepEqual(shown(mixed), ['2 discs', 'CD + Digital Media']);
    assert.deepEqual(shown(digital(['CD', 'CD'], ['cd'])), [
        '2 discs',
        '2× CD',
    ]);
    assert.deepEqual(shown(digital(['Digital Media', null])), [
        '2 discs',
        'Digital',
    ]);
    for (const unknown of [null, []]) {
        assert.equal(releaseDiscCount(digital(unknown)), null);
        assert.deepEqual(shown(digital(unknown)), [
            '? Discs unknown',
            'Digital',
        ]);
    }
});

test('Release card chips show only the Packaging MusicBrainz lists, and none for Packaging None', () => {
    const packagingChips = (details: Partial<CatalogRelease>) =>
        releaseDetailChips({
            ...release('10', 'Hope', null, null, ['digital']),
            ...details,
        }).filter(({ kind }) => kind === 'packaging');

    assert.deepEqual(packagingChips({ packaging: 'None' }), []);
    // Packaging named in a format description does not stand in for a
    // missing one.
    assert.deepEqual(
        packagingChips({
            packaging: null,
            formatDescriptions: ['Vinyl, LP, Album, Gatefold'],
        }),
        [{ kind: 'packaging', label: 'Packaging unknown', known: false }],
    );
});
