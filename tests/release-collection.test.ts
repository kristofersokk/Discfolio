import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
    releaseCollectionState,
    removeReleaseAction,
} from '@/library/release-collection';
import type { EditionSelection } from '@/library/schemas';

const deluxe = '00000000-0000-4000-8000-00000000000d';
const expanded = '00000000-0000-4000-8000-00000000000e';
const owned = '00000000-0000-4000-8000-000000000001';
const wanted = '00000000-0000-4000-8000-000000000002';
const other = '00000000-0000-4000-8000-000000000003';

function edition(
    id: string,
    libraryFormats: EditionSelection['libraryFormats'],
    wishlistFormats: EditionSelection['wishlistFormats'],
): EditionSelection {
    return {
        id,
        kind: 'named',
        name: id === deluxe ? 'Deluxe edition' : 'Expanded edition',
        derivedName: 'Edition',
        formats: ['cd', 'vinyl'],
        releasesUnlisted: false,
        libraryFormats,
        wishlistFormats,
        libraryCopyCount: libraryFormats?.length ?? 0,
        libraryCount: 0,
        wishlistCount: 0,
    };
}

const selections = {
    libraryReleaseIds: [owned],
    wishlistReleaseIds: [wanted],
    editions: [edition(deluxe, ['vinyl'], null), edition(expanded, null, [])],
};

test('a Release is in the Library or Wishlist when it is saved there exactly', () => {
    assert.deepEqual(releaseCollectionState(selections, owned), {
        library: true,
        wishlist: false,
        canWish: false,
    });
    assert.deepEqual(releaseCollectionState(selections, wanted), {
        library: false,
        wishlist: true,
        canWish: true,
    });
    assert.deepEqual(releaseCollectionState(selections, other), {
        library: false,
        wishlist: false,
        canWish: true,
    });
});

test('an owned Release wished for before wishes were blocked can still be unwished', () => {
    assert.equal(
        releaseCollectionState(
            { ...selections, wishlistReleaseIds: [owned] },
            owned,
        ).canWish,
        true,
    );
});

test('removing from the Library always goes through the collection dialog', () => {
    assert.equal(removeReleaseAction('library', selections), 'dialog');
});

test('a wanted Release is removed directly unless it is the last collection entry', () => {
    const counted = (libraryCount: number, wishlistCount: number) => ({
        ...selections,
        editions: [
            { ...edition(deluxe, null, null), libraryCount, wishlistCount },
        ],
    });
    assert.equal(removeReleaseAction('wishlist', counted(1, 1)), 'direct');
    assert.equal(removeReleaseAction('wishlist', counted(0, 2)), 'direct');
    assert.equal(removeReleaseAction('wishlist', counted(0, 1)), 'dialog');
});
