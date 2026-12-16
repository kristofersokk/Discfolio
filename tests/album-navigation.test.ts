import assert from 'node:assert/strict';
import { test } from 'node:test';
import { register } from 'tsx/esm/api';

register();
const { albumHref, pathWithSearchParams, safeAlbumReturnPath } =
    await import('../src/app/album-navigation.ts');

test('Album links preserve validated in-app return context', () => {
    const artistId = '00000000-0000-4000-8000-000000000001';
    const libraryPath = pathWithSearchParams('/', { format: 'cd' });

    assert.equal(libraryPath, '/?format=cd');
    assert.equal(
        albumHref(artistId, libraryPath),
        `/albums/${artistId}?returnTo=%2F%3Fformat%3Dcd`,
    );
    assert.equal(safeAlbumReturnPath(`/?format=cd`), '/?format=cd');
    assert.equal(
        safeAlbumReturnPath(`/artists/${artistId}`),
        `/artists/${artistId}`,
    );
});

test('invalid URL search params are not copied into Album return links', () => {
    assert.equal(pathWithSearchParams('/', { format: 1 }), '/');
    assert.equal(
        pathWithSearchParams('/', {
            format: 'cd',
            unexpected: 1,
            'invalid key': 'value',
        }),
        '/?format=cd',
    );
});

test('Album Back falls back instead of following external or unrelated routes', () => {
    assert.equal(safeAlbumReturnPath('https://example.invalid'), null);
    assert.equal(safeAlbumReturnPath('//example.invalid'), null);
    assert.equal(safeAlbumReturnPath('/settings'), null);
    assert.equal(
        safeAlbumReturnPath('/wishlist?format=vinyl'),
        '/wishlist?format=vinyl',
    );
});
