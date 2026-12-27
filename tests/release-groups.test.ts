import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
    releaseBadge,
    releaseDateLabels,
    releaseGroups,
} from '@/library/release-groups';
import type { CatalogRelease, Edition } from '@/library/schemas';

function release(
    id: string,
    date: string | null,
    extra: Partial<CatalogRelease> = {},
): CatalogRelease {
    return {
        id: `00000000-0000-4000-8000-${id.padStart(12, '0')}`,
        title: 'Example',
        status: 'Official',
        date,
        country: null,
        formats: ['cd'],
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
        ...extra,
    };
}

test('Release dates show the year, and the month where the year repeats', () => {
    const labels = releaseDateLabels([
        release('1', '2020-10-09'),
        release('2', '2016-04-15'),
        release('3', '1985-01-25'),
        release('4', '1985'),
        release('5', '2016-11'),
        release('6', null),
    ]);
    assert.deepEqual(
        [...labels.entries()].map(([id, label]) => [id.slice(-1), label]),
        [
            ['1', '2020'],
            ['2', 'Apr 2016'],
            ['3', 'Jan 1985'],
            ['4', '1985'],
            ['5', 'Nov 2016'],
        ],
    );
});

function edition(id: string, name: string): Edition {
    return {
        id: `00000000-0000-4000-8000-0000000000${id}`,
        kind: 'named',
        name,
        derivedName: name,
        formats: ['cd'],
        releaseIds: [],
        movedReleaseIds: [],
    };
}

test('Releases group under their Editions in Edition order with the usual track count', () => {
    const standard = edition('e1', 'Standard edition');
    const deluxe = edition('e2', 'Deluxe edition');
    const empty = edition('e3', 'Tour edition');
    const shown = [
        release('1', '2020', { editionId: deluxe.id, trackCount: 24 }),
        release('2', '2016', { editionId: standard.id, trackCount: 10 }),
        release('4', '1985', { editionId: standard.id, trackCount: 11 }),
        release('5', '1990', { editionId: null }),
    ];
    // The filter hides Release 3; the track count still counts it.
    const hidden = release('3', '1985', {
        editionId: standard.id,
        trackCount: 10,
    });
    const all = [...shown, hidden];
    const visible = shown;
    const groups = releaseGroups([standard, deluxe, empty], all, visible);
    assert.deepEqual(
        groups.map((group) => ({
            name: group.edition?.name ?? null,
            trackCount: group.trackCount,
            releases: group.releases.map(({ id }) => id.slice(-1)),
        })),
        [
            { name: 'Standard edition', trackCount: 10, releases: ['2', '4'] },
            { name: 'Deluxe edition', trackCount: 24, releases: ['1'] },
            { name: null, trackCount: null, releases: ['5'] },
        ],
    );
});

test('a tie for the usual track count goes to the lowest, whatever the order', () => {
    const standard = edition('e1', 'Standard edition');
    const releases = [
        release('1', '2020', { editionId: standard.id, trackCount: 11 }),
        release('2', '2016', { editionId: standard.id, trackCount: 10 }),
    ];
    for (const listed of [releases, releases.toReversed()])
        assert.equal(
            releaseGroups([standard], listed, listed)[0]?.trackCount,
            10,
        );
});

test('the disambiguation badge is left out when it only repeats the Edition name', () => {
    const deluxe = edition('e2', 'Deluxe edition');
    const badge = (disambiguation: string | null) =>
        releaseBadge(release('1', null, { disambiguation }), deluxe);
    assert.equal(badge('deluxe edition'), null);
    assert.equal(badge('DELUXE EDITION'), null);
    assert.equal(badge(' deluxe edition'), ' deluxe edition');
    assert.equal(badge('deluxe edition, 180g'), 'deluxe edition, 180g');
    assert.equal(badge(null), null);
    assert.equal(
        releaseBadge(release('1', null, { disambiguation: 'deluxe' }), null),
        'deluxe',
    );
});
