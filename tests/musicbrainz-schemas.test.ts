// The generated MusicBrainz schemas, checked against responses shaped like the
// MusicBrainz server's JSON serializers produce them. Each case covers a gap in
// the apis.io OpenAPI files that openapi/musicbrainz/overlay.yml corrects.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
    zArtist,
    zBrowseOrSearchReleaseGroupsResponse,
    zLabel,
    zRecording,
    zRelease,
    zReleaseGroup,
    zSearchReleaseGroupsResponse,
    zTrack,
} from '@/catalog/musicbrainz-schemas.gen';

const area = {
    id: '489ce91b-6658-3307-9877-795b68554c98',
    name: 'United States',
    'sort-name': 'United States',
    disambiguation: '',
    'iso-3166-1-codes': ['US'],
    type: null,
    'type-id': null,
};

test('a Release keeps every release event and its aliases', () => {
    const release = zRelease.parse({
        id: 'c6f3d4b4-8a64-4bdc-9a11-6a1a2bcbf1f0',
        title: 'Nevermind',
        date: '1991-09-24',
        country: 'US',
        'release-events': [
            { date: '1991-09-24', area },
            { date: '', area: null },
        ],
        aliases: [
            {
                name: 'Nevermind (Remastered)',
                'sort-name': 'Nevermind (Remastered)',
                locale: null,
                primary: null,
                type: null,
                'type-id': null,
                begin: null,
                end: null,
                ended: false,
            },
        ],
    });

    assert.deepEqual(release['release-events'], [
        { date: '1991-09-24', area },
        { date: '', area: null },
    ]);
    assert.equal(release.aliases?.[0]?.name, 'Nevermind (Remastered)');
    assert.equal(release.aliases?.[0]?.ended, false);
});

test('a Release accepts the null values MusicBrainz gives unknown media, labels and tracks', () => {
    const release = zRelease.parse({
        id: 'c6f3d4b4-8a64-4bdc-9a11-6a1a2bcbf1f0',
        title: 'Untitled',
        'text-representation': { language: null, script: null },
        'label-info': [{ 'catalog-number': 'none', label: null }],
        media: [
            {
                position: 1,
                title: '',
                format: null,
                'format-id': null,
                'track-count': 1,
                'track-offset': 0,
                tracks: [
                    {
                        id: '2c4f6a1e-5a1f-4c3e-9a77-1d0b0e1f2a3b',
                        position: 1,
                        number: '1',
                        title: 'Intro',
                        length: null,
                        recording: {
                            id: '0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d',
                            title: 'Intro',
                            disambiguation: '',
                            length: null,
                            video: false,
                        },
                    },
                ],
            },
        ],
    });

    assert.equal(release['label-info']?.[0]?.label, null);
    assert.equal(release.media?.[0]?.format, null);
    assert.equal(release.media?.[0]?.['track-offset'], 0);
    assert.equal(release.media?.[0]?.tracks?.[0]?.length, null);
    assert.equal(release.media?.[0]?.tracks?.[0]?.recording?.length, null);
    assert.deepEqual(release['text-representation'], {
        language: null,
        script: null,
    });
});

test('a Release can be Expunged', () => {
    assert.equal(
        zRelease.parse({ title: 'Gone', status: 'Expunged' }).status,
        'Expunged',
    );
});

const artistCredit = [
    {
        name: 'RAYE',
        joinphrase: ' & ',
        artist: {
            id: '1f8ac8ea-5a68-4bb8-a7ba-1e1c2a3f4b5c',
            name: 'RAYE',
            'sort-name': 'RAYE',
            disambiguation: 'UK singer-songwriter',
            type: 'Person',
            'type-id': 'b6e035f4-3ce9-331c-97df-83397230b0df',
        },
    },
];

test('release groups, tracks and recordings keep their artist credits', () => {
    assert.deepEqual(
        zReleaseGroup.parse({ title: 'Album', 'artist-credit': artistCredit })[
            'artist-credit'
        ],
        artistCredit,
    );
    assert.deepEqual(
        zTrack.parse({ title: 'Track', 'artist-credit': artistCredit })[
            'artist-credit'
        ],
        artistCredit,
    );
    assert.deepEqual(
        zRecording.parse({ title: 'Song', 'artist-credit': artistCredit })[
            'artist-credit'
        ],
        artistCredit,
    );
});

test('release groups, tracks and recordings check the shape of their artist credits', () => {
    const invalid = [{ name: 42, artist: { id: 'not an MBID' } }];
    for (const schema of [zReleaseGroup, zTrack, zRecording]) {
        assert.equal(
            schema.safeParse({ title: 'x', 'artist-credit': invalid }).success,
            false,
        );
    }
});

test('an Artist accepts the null values MusicBrainz gives an unknown type, area and begin date', () => {
    const artist = zArtist.parse({
        id: '1f8ac8ea-5a68-4bb8-a7ba-1e1c2a3f4b5c',
        name: 'Anonymous',
        'sort-name': 'Anonymous',
        disambiguation: '',
        type: null,
        'type-id': null,
        gender: null,
        'gender-id': null,
        country: null,
        area: null,
        'begin-area': null,
        'end-area': null,
        'life-span': { begin: null, end: null, ended: false },
    });

    assert.equal(artist['type-id'], null);
    assert.equal(artist.area, null);
    assert.equal(artist['life-span']?.begin, null);
    assert.equal(
        zLabel.parse({ name: 'Label', area: null, country: null }).area,
        null,
    );
});

test('release group browse and search responses keep their counts and release groups', () => {
    const group = {
        id: '0b5e4bd4-7f3c-4b0f-9d6e-2a7a1c3b5d6e',
        title: 'Album',
    };
    const browse = zBrowseOrSearchReleaseGroupsResponse.parse({
        'release-group-count': 120,
        'release-group-offset': 100,
        'release-groups': [group],
    });
    assert.deepEqual(browse, {
        'release-group-count': 120,
        'release-group-offset': 100,
        'release-groups': [group],
    });

    const search = zSearchReleaseGroupsResponse.parse({
        created: '2026-12-21T10:00:00.000Z',
        count: 1,
        offset: 0,
        'release-groups': [{ ...group, score: 100 }],
    });
    assert.equal(search.count, 1);
    assert.equal(search['release-groups']?.[0]?.score, 100);
});

test('an unrated release group has a null rating value', () => {
    assert.deepEqual(
        zReleaseGroup.parse({
            title: 'Album',
            rating: { value: null, 'votes-count': 0 },
        }).rating,
        { value: null, 'votes-count': 0 },
    );
});
