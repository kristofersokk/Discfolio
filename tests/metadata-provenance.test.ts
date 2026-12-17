import assert from 'node:assert/strict';
import { test } from 'node:test';
import { namedEditionsResponseSchema } from '../src/library/schemas.ts';
import {
    getDisplayedMetadataEntry,
    metadataProvenance,
    mergeMetadataValues,
    mergeSourceIdentifier,
    updateAlbumMetadataRecord,
    updateReleaseMetadataRecord,
    type MetadataOwnedFormat,
    type MetadataValues,
} from '../src/library/metadata.ts';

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

test('MusicBrainz is displayed before Discogs while retaining both source values', () => {
    const musicBrainz = mergeMetadataValues(
        {},
        { title: 'Blue Album' },
        'musicbrainz',
    );
    const bothSources = mergeMetadataValues(
        musicBrainz,
        { title: 'The Blue Album' },
        'discogs',
    );

    assert.deepEqual(bothSources.title, {
        musicbrainz: 'Blue Album',
        discogs: 'The Blue Album',
    });
    assert.deepEqual(getDisplayedMetadataEntry(bothSources, 'title'), {
        source: 'musicbrainz',
        value: 'Blue Album',
    });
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
    const afterDiscogsRefresh = mergeMetadataValues(
        afterMusicBrainzRefresh,
        { title: 'Discogs title', year: '1999' },
        'discogs',
    );
    const afterUserCorrection = mergeMetadataValues(
        afterDiscogsRefresh,
        { title: 'My title correction' },
        'user',
    );

    assert.deepEqual(getDisplayedMetadataEntry(afterDiscogsRefresh, 'title'), {
        source: 'unknown',
        value: 'Collector corrected title',
    });
    assert.deepEqual(getDisplayedMetadataEntry(afterDiscogsRefresh, 'year'), {
        source: 'unknown',
        value: '1997',
    });
    assert.deepEqual(getDisplayedMetadataEntry(afterDiscogsRefresh, 'artist'), {
        source: 'musicbrainz',
        value: 'Updated artist',
    });
    assert.deepEqual(getDisplayedMetadataEntry(afterUserCorrection, 'title'), {
        source: 'user',
        value: 'My title correction',
    });
    assert.deepEqual(afterUserCorrection.title, {
        unknown: 'Collector corrected title',
        musicbrainz: 'Catalog title',
        discogs: 'Discogs title',
        user: 'My title correction',
    });
});

test('missing fields and one-provider refreshes preserve the other source facts', () => {
    const musicBrainzFacts = mergeMetadataValues(
        {},
        { title: 'Saved by MusicBrainz', year: '2001' },
        'musicbrainz',
    );
    const cached = mergeMetadataValues(
        musicBrainzFacts,
        { year: '2002', country: 'GB' },
        'discogs',
    );
    const partialRefresh = mergeMetadataValues(
        cached,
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
        source: 'discogs',
        value: 'GB',
    });
});

test('refreshing one catalog identity does not replace another source identity', () => {
    const linked = mergeSourceIdentifier(
        mergeSourceIdentifier({}, 'musicbrainz', 'mb-release'),
        'discogs',
        'discogs-release',
    );
    const refreshedMusicBrainz = mergeSourceIdentifier(
        linked,
        'musicbrainz',
        'mb-release',
    );

    assert.deepEqual(refreshedMusicBrainz, {
        musicbrainz: 'mb-release',
        discogs: 'discogs-release',
    });
});

test('provider updates display Discogs-only fields without replacing MusicBrainz facts', () => {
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
        sourceIds: { musicbrainz: 'mb-release' },
    };
    updateAlbumMetadataRecord(album, 'discogs', 'discogs-release', {
        title: 'The Blue Album',
        year: '1998',
    });

    assert.deepEqual(album.sourceIds, {
        musicbrainz: 'mb-release',
        discogs: 'discogs-release',
    });
    assert.equal(album.title, 'Blue Album');
    assert.equal(album.year, '1998');
    assert.deepEqual(getDisplayedMetadataEntry(album.metadataValues, 'title'), {
        source: 'musicbrainz',
        value: 'Blue Album',
    });
    assert.deepEqual(getDisplayedMetadataEntry(album.metadataValues, 'year'), {
        source: 'discogs',
        value: '1998',
    });

    const release = {
        title: 'Blue Album',
        status: 'Official',
        date: null,
        country: null,
        formats: ['cd'] as MetadataOwnedFormat[],
        metadataValues: mergeMetadataValues(
            {},
            { title: 'Blue Album', status: 'Official', formats: ['cd'] },
            'musicbrainz',
        ),
        sourceIds: { musicbrainz: 'mb-release' },
    };
    updateReleaseMetadataRecord(release, 'discogs', 'discogs-release', {
        title: 'The Blue Album',
        date: '1998',
        country: 'GB',
        formats: ['vinyl'],
    });

    assert.equal(release.title, 'Blue Album');
    assert.equal(release.date, '1998');
    assert.equal(release.country, 'GB');
    assert.deepEqual(release.formats, ['cd']);
    assert.equal(
        getDisplayedMetadataEntry(release.metadataValues, 'country')?.source,
        'discogs',
    );
});
