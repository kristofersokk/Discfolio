import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
    getDisplayedMetadataEntry,
    mergeMetadataValues,
    mergeSourceIdentifier,
    type MetadataValues,
} from '../src/library/metadata.ts';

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
