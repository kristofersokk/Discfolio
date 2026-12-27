import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
    releaseCollectionState,
    releaseElsewhereText,
    removeReleaseAction,
} from '@/library/release-collection';
import { movedReleasesNote } from '@/library/edition-presentation';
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
        movedReleases: [],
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
    releasesElsewhere: [],
    editions: [edition(deluxe, ['vinyl'], null), edition(expanded, null, [])],
};

test('a Release is in the Library or Wishlist when it is saved there exactly', () => {
    assert.deepEqual(releaseCollectionState(selections, owned), {
        library: true,
        wishlist: false,
        elsewhere: null,
        blocked: { library: null, wishlist: 'Already in your Library' },
    });
    assert.deepEqual(releaseCollectionState(selections, wanted), {
        library: false,
        wishlist: true,
        elsewhere: null,
        blocked: { library: null, wishlist: null },
    });
    assert.deepEqual(releaseCollectionState(selections, other), {
        library: false,
        wishlist: false,
        elsewhere: null,
        blocked: { library: null, wishlist: null },
    });
});

test('an owned Release wished for before wishes were blocked can still be unwished', () => {
    assert.equal(
        releaseCollectionState(
            { ...selections, wishlistReleaseIds: [owned] },
            owned,
        ).blocked.wishlist,
        null,
    );
});

const first = { id: deluxe, title: 'First' };
const second = { id: expanded, title: 'Second' };

test('a Release that another Album holds is not added here, but an entry it has here can be removed', () => {
    const elsewhere = { releaseId: other, library: [first], wishlist: [] };
    const state = (releaseIds: Partial<typeof selections>) =>
        releaseCollectionState(
            { ...selections, releasesElsewhere: [elsewhere], ...releaseIds },
            other,
        );
    const reason = 'In your Library under First';
    assert.deepEqual(state({}), {
        library: false,
        wishlist: false,
        elsewhere,
        blocked: { library: reason, wishlist: reason },
    });
    assert.deepEqual(state({ libraryReleaseIds: [other] }).blocked, {
        library: null,
        wishlist: 'Already in your Library',
    });
    assert.deepEqual(state({ wishlistReleaseIds: [other] }).blocked, {
        library: reason,
        wishlist: null,
    });
});

test('one sentence names every Album that holds the Release', () => {
    for (const [library, wishlist, text] of [
        [[], [first], 'On your Wishlist under First'],
        [[first, second], [], 'In your Library under First and Second'],
        [
            [first],
            [second],
            'In your Library under First and on your Wishlist under Second',
        ],
        [[first], [first], 'In your Library and on your Wishlist under First'],
    ] as const)
        assert.equal(
            releaseElsewhereText({
                library: [...library],
                wishlist: [...wishlist],
            }),
            text,
        );
});

test('the note on an Edition says which entries name Releases of other Albums', () => {
    const entry = (copies: number, wishes: number, album = first) => ({
        copies,
        wishes,
        album,
    });
    assert.equal(movedReleasesNote([]), null);
    for (const [moved, heading, text, albums] of [
        [
            [entry(1, 0)],
            'Release moved',
            'Your Copy’s Release is now on another Album.',
            [first],
        ],
        [
            [entry(0, 1)],
            'Release moved',
            'Your wish’s Release is now on another Album.',
            [first],
        ],
        [
            [entry(2, 1)],
            'Release moved',
            'Your Copies’ and wish’s Release is now on another Album.',
            [first],
        ],
        [
            [entry(1, 0), entry(1, 0)],
            'Releases moved',
            'Your Copies’ Releases are now on another Album.',
            [first],
        ],
        [
            [entry(1, 0), entry(0, 1, second)],
            'Releases moved',
            'Your Copy’s and wish’s Releases are now on other Albums.',
            [first, second],
        ],
    ] as const)
        assert.deepEqual(movedReleasesNote([...moved]), {
            heading,
            text,
            albums,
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
