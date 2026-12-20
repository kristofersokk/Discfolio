import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
    previewAlbums,
    previewReleases,
    previewWishlistAlbums,
} from '../src/demo-mode/fixtures.ts';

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
