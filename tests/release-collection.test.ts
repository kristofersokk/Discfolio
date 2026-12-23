import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
    addReleaseChange,
    releaseCollectionState,
    removeReleaseAction,
    removeWishChange,
} from '@/library/release-collection';
import {
    editionSelectionsChangeSchema,
    type EditionSelection,
} from '@/library/schemas';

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
    });
    assert.deepEqual(releaseCollectionState(selections, wanted), {
        library: false,
        wishlist: true,
    });
    assert.deepEqual(releaseCollectionState(selections, other), {
        library: false,
        wishlist: false,
    });
});

test('adding a Release to the Library keeps every Edition-level Copy', () => {
    const change = addReleaseChange('library', selections, {
        id: other,
        editionId: expanded,
    });
    assert.deepEqual(change, {
        list: 'library',
        removeReleaseIds: [],
        selections: [
            {
                editionId: deluxe,
                formats: ['vinyl'],
                releaseIds: [],
                removeWishReleaseIds: [],
            },
            {
                editionId: expanded,
                formats: null,
                releaseIds: [other],
                removeWishReleaseIds: [],
            },
        ],
    });
    assert.ok(editionSelectionsChangeSchema.safeParse(change).success);
});

test('adding a Release to an Edition with Edition-level Copies keeps their Formats', () => {
    const change = addReleaseChange('library', selections, {
        id: other,
        editionId: deluxe,
    });
    assert.deepEqual(change?.selections, [
        {
            editionId: deluxe,
            formats: ['vinyl'],
            releaseIds: [other],
            removeWishReleaseIds: [],
        },
    ]);
});

test('adding a Release to the Wishlist keeps every Edition-level wish', () => {
    const change = addReleaseChange('wishlist', selections, {
        id: other,
        editionId: deluxe,
    });
    assert.deepEqual(change, {
        list: 'wishlist',
        removeReleaseIds: [],
        selections: [
            {
                editionId: deluxe,
                formats: null,
                releaseIds: [other],
                removeWishReleaseIds: [],
            },
            {
                editionId: expanded,
                formats: [],
                releaseIds: [],
                removeWishReleaseIds: [],
            },
        ],
    });
});

test('a Release that is not in an Edition yet cannot be added', () => {
    assert.equal(
        addReleaseChange('library', selections, { id: other, editionId: null }),
        null,
    );
});

test('removing a wanted Release keeps every Edition-level wish', () => {
    assert.deepEqual(removeWishChange(selections, wanted), {
        list: 'wishlist',
        removeReleaseIds: [wanted],
        selections: [
            {
                editionId: expanded,
                formats: [],
                releaseIds: [],
                removeWishReleaseIds: [],
            },
        ],
    });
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
