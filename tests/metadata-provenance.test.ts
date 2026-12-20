import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
    metadataProvenanceSchema,
    metadataValuesSchema,
    namedEditionsResponseSchema,
    sourceIdentifiersSchema,
} from '@/library/schemas';
import {
    getDisplayedMetadataEntry,
    metadataProvenance,
    mergeMetadataValues,
    metadataSources,
    updateAlbumMetadataRecord,
    updateReleaseMetadataRecord,
    type MetadataOwnedFormat,
    type MetadataValues,
} from '@/library/metadata';

test('displayed source survives different key order in saved artist credits', () => {
    assert.deepEqual(
        metadataProvenance(
            {
                credits: {
                    musicbrainz: [{ id: null, name: 'Artist', joinPhrase: '' }],
                },
            },
            ['credits'],
            { credits: [{ name: 'Artist', joinPhrase: '', id: null }] },
        ),
        { credits: 'musicbrainz' },
    );
});

test('Album detail response retains conflicting source values', () => {
    const result = namedEditionsResponseSchema.parse({
        album: {
            id: '00000000-0000-4000-8000-000000000008',
            title: 'My title',
            artist: 'Artist',
            year: null,
            credits: [],
            metadataValues: {
                title: { user: 'My title', musicbrainz: 'Catalog title' },
            },
        },
        editions: [],
    });
    assert.deepEqual(result.album?.metadataValues?.title, {
        user: 'My title',
        musicbrainz: 'Catalog title',
    });
});

test('MusicBrainz is the only catalog origin; collector corrections and legacy values remain', () => {
    assert.deepEqual(metadataSources, [
        'musicbrainz',
        'user',
        'locally-inferred',
        'unknown',
    ]);
    assert.equal(
        metadataValuesSchema.safeParse({
            title: { 'other-catalog': 'Blue Album' },
        }).success,
        false,
    );
    assert.equal(
        metadataProvenanceSchema.safeParse({ title: 'other-catalog' }).success,
        false,
    );
    assert.deepEqual(
        sourceIdentifiersSchema.safeParse({ musicbrainz: 'mb-release' }).data,
        { musicbrainz: 'mb-release' },
    );
    assert.equal(
        sourceIdentifiersSchema.safeParse({
            'other-catalog': 'other-release',
        }).success,
        false,
    );
    assert.equal(
        sourceIdentifiersSchema.safeParse({ user: 'mb-release' }).success,
        false,
    );
});

test('user corrections and unknown legacy values survive independent source refreshes', () => {
    const legacy: MetadataValues = {
        title: { unknown: 'Collector corrected title' },
        year: { unknown: '1997' },
        artist: { musicbrainz: 'Catalog artist' },
    };
    const afterMusicBrainzRefresh = mergeMetadataValues(
        legacy,
        { title: 'Catalog title', year: '1998', artist: 'Updated artist' },
        'musicbrainz',
    );
    const afterUserCorrection = mergeMetadataValues(
        afterMusicBrainzRefresh,
        { title: 'My title correction' },
        'user',
    );

    assert.deepEqual(
        getDisplayedMetadataEntry(afterMusicBrainzRefresh, 'title'),
        {
            source: 'unknown',
            value: 'Collector corrected title',
        },
    );
    assert.deepEqual(
        getDisplayedMetadataEntry(afterMusicBrainzRefresh, 'year'),
        {
            source: 'unknown',
            value: '1997',
        },
    );
    assert.deepEqual(
        getDisplayedMetadataEntry(afterMusicBrainzRefresh, 'artist'),
        {
            source: 'musicbrainz',
            value: 'Updated artist',
        },
    );
    assert.deepEqual(getDisplayedMetadataEntry(afterUserCorrection, 'title'), {
        source: 'user',
        value: 'My title correction',
    });
    assert.deepEqual(afterUserCorrection.title, {
        unknown: 'Collector corrected title',
        musicbrainz: 'Catalog title',
        user: 'My title correction',
    });
});

test('a partial MusicBrainz refresh keeps the facts it does not return and the collector corrections', () => {
    const saved = mergeMetadataValues(
        mergeMetadataValues(
            {},
            { title: 'Saved by MusicBrainz', year: '2001', country: 'GB' },
            'musicbrainz',
        ),
        { country: 'US' },
        'user',
    );
    const partialRefresh = mergeMetadataValues(
        saved,
        { title: 'Updated by MusicBrainz' },
        'musicbrainz',
    );

    assert.deepEqual(getDisplayedMetadataEntry(partialRefresh, 'title'), {
        source: 'musicbrainz',
        value: 'Updated by MusicBrainz',
    });
    assert.deepEqual(getDisplayedMetadataEntry(partialRefresh, 'year'), {
        source: 'musicbrainz',
        value: '2001',
    });
    assert.deepEqual(getDisplayedMetadataEntry(partialRefresh, 'country'), {
        source: 'user',
        value: 'US',
    });
});

test('MusicBrainz refreshes update the MusicBrainz identity and the displayed facts', () => {
    const album = {
        title: 'Blue Album',
        artist: 'Artist',
        year: null,
        credits: [],
        metadataValues: mergeMetadataValues(
            {},
            { title: 'Blue Album', artist: 'Artist' },
            'musicbrainz',
        ),
        sourceIds: { musicbrainz: 'mb-album' },
    };
    updateAlbumMetadataRecord(album, 'musicbrainz', 'mb-album', {
        title: 'The Blue Album',
        year: '1998',
    });

    assert.deepEqual(album.sourceIds, { musicbrainz: 'mb-album' });
    assert.equal(album.title, 'The Blue Album');
    assert.equal(album.year, '1998');

    const release = {
        title: 'Blue Album',
        status: 'Official',
        date: null,
        country: 'US',
        formats: ['cd'] as MetadataOwnedFormat[],
        metadataValues: mergeMetadataValues(
            mergeMetadataValues(
                {},
                { title: 'Blue Album', status: 'Official', formats: ['cd'] },
                'musicbrainz',
            ),
            { country: 'US' },
            'user',
        ),
        sourceIds: { musicbrainz: 'mb-release' },
    };
    updateReleaseMetadataRecord(release, 'musicbrainz', 'mb-release', {
        date: '1998',
        country: 'GB',
        formats: ['vinyl'],
    });

    assert.deepEqual(release.sourceIds, { musicbrainz: 'mb-release' });
    assert.equal(release.title, 'Blue Album');
    assert.equal(release.date, '1998');
    assert.equal(release.country, 'US');
    assert.deepEqual(release.formats, ['vinyl']);
    assert.deepEqual(release.metadataValues.country, {
        musicbrainz: 'GB',
        user: 'US',
    });
});
