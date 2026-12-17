import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { AlbumDetail } from '../src/catalog/musicbrainz.ts';
import {
    filterDiscography,
    sortDiscography,
} from '../src/app/artists/discography-utils.ts';

const artistId = '00000000-0000-0000-0000-000000000001';
let nextAlbumNumber = 0;
const album = (
    title: string,
    year: string | null,
    artist = 'Artist',
): AlbumDetail => ({
    id: `${artistId.slice(0, -12)}${String(++nextAlbumNumber).padStart(12, '0')}`,
    title,
    artist,
    year,
    credits: [{ id: artistId, name: artist, joinPhrase: '' }],
});

test('discographies sort by newest year by default and keep unknown years last', () => {
    const albums = [
        album('Unknown', null),
        album('Older', '1999'),
        album('Zulu', '2005'),
        album('Alpha', '2005'),
    ];

    assert.deepEqual(
        sortDiscography(albums, 'year-desc').map(({ title }) => title),
        ['Alpha', 'Zulu', 'Older', 'Unknown'],
    );
    assert.deepEqual(
        sortDiscography(albums, 'year-asc').map(({ title }) => title),
        ['Older', 'Alpha', 'Zulu', 'Unknown'],
    );
    assert.deepEqual(
        sortDiscography(albums, 'title').map(({ title }) => title),
        ['Alpha', 'Older', 'Unknown', 'Zulu'],
    );
});

test('discography filtering matches Album and Artist text case-insensitively', () => {
    const albums = [
        album('Radiohead', '2000'),
        album('Blue Lines', '1991', 'Massive Attack'),
        album('Solo', null, 'Thom Yorke'),
    ];

    assert.deepEqual(
        filterDiscography(albums, '  MASSIVE ').map(({ title }) => title),
        ['Blue Lines'],
    );
    assert.deepEqual(
        filterDiscography(albums, 'head').map(({ title }) => title),
        ['Radiohead'],
    );
    assert.deepEqual(filterDiscography(albums, 'no match'), []);
});
