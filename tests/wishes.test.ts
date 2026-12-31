import assert from 'node:assert/strict';
import { test } from 'node:test';
import { wishesBelow, wishesBelowAlbum } from '@/library/wishes';

test('the wishes below a heart are counted in words', () => {
    for (const [counts, sentence] of [
        [{ editions: 1, releases: 3 }, '1 Edition and 3 Releases'],
        [{ editions: 12, releases: 1 }, '12 Editions and 1 Release'],
        [{ editions: 2, releases: 0 }, '2 Editions'],
        [{ releases: 1 }, '1 Release'],
    ] as const) {
        const count =
            ('editions' in counts ? counts.editions : 0) + counts.releases;
        assert.deepEqual(wishesBelow(counts), {
            count,
            sentence: `${sentence} on your Wishlist`,
        });
        assert.deepEqual(wishesBelow(counts, true), {
            count,
            sentence: `${sentence} also on your Wishlist`,
        });
    }
    assert.equal(wishesBelow({ editions: 0, releases: 0 }, true), null);
});

test('the Album counts wishes for its Editions and Releases, not its own', () => {
    const editions = [
        // A wish for any Format, one for a Format, and none.
        { wishlistFormats: [] },
        { wishlistFormats: ['cd' as const] },
        { wishlistFormats: null },
    ];
    const wishlistReleaseIds = ['one'];
    assert.deepEqual(
        wishesBelowAlbum({
            albumWishFormats: null,
            wishlistReleaseIds,
            editions,
        }),
        { count: 3, sentence: '2 Editions and 1 Release on your Wishlist' },
    );
    assert.deepEqual(
        wishesBelowAlbum({
            albumWishFormats: [],
            wishlistReleaseIds,
            editions,
        }),
        {
            count: 3,
            sentence: '2 Editions and 1 Release also on your Wishlist',
        },
    );
    assert.equal(
        wishesBelowAlbum({
            albumWishFormats: [],
            wishlistReleaseIds: [],
            editions: [{ wishlistFormats: null }],
        }),
        null,
    );
});
