import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
    previewAlbums,
    previewReleases,
    previewWishlistAlbums,
} from '../src/demo-mode/fixtures.ts';
import { realCatalogFixtures } from '../src/demo-mode/real-catalog-fixtures.ts';

test('demo catalog includes 100 real Library Albums and 50 Wishlist Albums', () => {
    assert.equal(previewAlbums.length, 100);
    assert.equal(previewWishlistAlbums.length, 50);
});

test('demo catalog includes RAYE and Tom Misch identities', () => {
    const titles = previewAlbums
        .concat(previewWishlistAlbums)
        .map((album) => album.title);

    assert.ok(titles.includes('THIS MUSIC MAY CONTAIN HOPE.'));
    assert.ok(titles.includes('Full Circle'));
});

test('demo catalog does not invent exact Release records', () => {
    assert.deepEqual(previewReleases, []);
});

test('demo catalog uses unique real source identities', () => {
    const releaseIds = realCatalogFixtures.map((album) => album.releaseGroupId);
    assert.equal(new Set(releaseIds).size, 150);

    assert.ok(
        realCatalogFixtures.some(
            (album) =>
                album.title === 'THIS MUSIC MAY CONTAIN HOPE.' &&
                album.artistId === '8be564c3-dfba-440b-af8c-4ffbceeef45e',
        ),
    );
    assert.ok(
        realCatalogFixtures.some(
            (album) =>
                album.title === 'Full Circle' &&
                album.artistId === 'fc3e8983-1f51-4c80-b2b5-146bf2162dc2',
        ),
    );
});
