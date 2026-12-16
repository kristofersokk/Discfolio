import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { SavedAlbum } from '../src/library/schemas.ts';
import {
    filterLibraryByFormat,
    getAvailableLibraryFormats,
    parseLibraryFormatFilter,
} from '../src/library/library-format-filter.ts';

const standardEdition: SavedAlbum = {
    id: '00000000-0000-4000-8000-000000000001',
    title: 'Mixed formats',
    artist: 'Collector',
    year: null,
    credits: [],
    formats: ['cd'],
    hasUnknownFormat: true,
};
const vinylEdition: SavedAlbum = {
    id: standardEdition.id,
    title: standardEdition.title,
    artist: standardEdition.artist,
    year: null,
    credits: [],
    formats: ['vinyl'],
    editionId: '00000000-0000-4000-8000-000000000002',
    editionName: 'Deluxe',
    hasUnknownFormat: false,
};
const cassetteEdition: SavedAlbum = {
    id: '00000000-0000-4000-8000-000000000003',
    title: 'Cassette only',
    artist: 'Collector',
    year: null,
    credits: [],
    formats: ['cassette'],
    hasUnknownFormat: false,
};

test('Library format options reflect owned formats and unknown Copies only', () => {
    assert.deepEqual(
        getAvailableLibraryFormats([
            standardEdition,
            vinylEdition,
            cassetteEdition,
        ]),
        ['vinyl', 'cd', 'cassette', 'unknown'],
    );
});

test('format filters retain only matching Editions, including mixed known and unknown Copies', () => {
    const albums = [standardEdition, vinylEdition, cassetteEdition];
    assert.deepEqual(
        filterLibraryByFormat(albums, 'cd').map((album) => album.editionName),
        [undefined],
    );
    assert.deepEqual(
        filterLibraryByFormat(albums, 'unknown').map(
            (album) => album.editionName,
        ),
        [undefined],
    );
    assert.deepEqual(
        filterLibraryByFormat(albums, 'vinyl').map(
            (album) => album.editionName,
        ),
        ['Deluxe'],
    );
    assert.deepEqual(filterLibraryByFormat(albums, 'digital'), []);
});

test('URL filters accept supported values and default invalid values to All formats', () => {
    assert.equal(parseLibraryFormatFilter('unknown'), 'unknown');
    assert.equal(parseLibraryFormatFilter('digital'), 'digital');
    assert.equal(parseLibraryFormatFilter(undefined), 'all');
    assert.equal(parseLibraryFormatFilter('streaming'), 'all');
    assert.equal(parseLibraryFormatFilter(['cd', 'vinyl']), 'all');
});
