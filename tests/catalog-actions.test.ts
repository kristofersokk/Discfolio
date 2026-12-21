import assert from 'node:assert/strict';
import { test } from 'node:test';
import { register } from 'tsx/esm/api';

register();
const { albumRefreshMenuActions, editionReleases, musicBrainzUrl } =
    await import('@/app/catalog-actions');

const release = (
    id: string,
    editionId: string | null,
    standard = false,
    uncertain = false,
) => ({
    id,
    title: `Release ${id}`,
    status: null,
    date: null,
    country: null,
    formats: [],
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
    uncertain,
    editionId,
    standard,
});

test('Album refresh actions remain separately named and membership-aware', () => {
    assert.deepEqual(
        albumRefreshMenuActions({
            hasMembership: false,
            refreshingAlbum: false,
            refreshingReleases: false,
        }),
        [{ action: 'releases', label: 'Refresh releases', disabled: false }],
    );
    assert.deepEqual(
        albumRefreshMenuActions({
            hasMembership: true,
            refreshingAlbum: true,
            refreshingReleases: true,
        }),
        [
            {
                action: 'metadata',
                label: 'Refresh album metadata',
                disabled: true,
            },
            { action: 'releases', label: 'Refresh releases', disabled: true },
        ],
    );
});

test('MusicBrainz source URLs target the matching catalog entity', () => {
    const id = '00000000-0000-4000-8000-000000000001';
    assert.equal(
        musicBrainzUrl('artist', id),
        `https://musicbrainz.org/artist/${id}`,
    );
    assert.equal(
        musicBrainzUrl('release-group', id),
        `https://musicbrainz.org/release-group/${id}`,
    );
    assert.equal(
        musicBrainzUrl('release', id),
        `https://musicbrainz.org/release/${id}`,
    );
});

test('Edition source actions include only associated, certain Releases', () => {
    const releases = [
        release('standard', null, true),
        release('edition', 'edition-id'),
        release('unassigned', null),
        release('uncertain', 'edition-id', false, true),
    ];

    assert.deepEqual(
        editionReleases(releases, { editionId: null, standard: true }).map(
            ({ id }) => id,
        ),
        ['standard'],
    );
    assert.deepEqual(
        editionReleases(releases, {
            editionId: 'edition-id',
            standard: false,
        }).map(({ id }) => id),
        ['edition'],
    );
    assert.deepEqual(
        editionReleases(releases, { editionId: null, standard: false }),
        [],
    );
});
