import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { SavedAlbum, WishedAlbum } from '@/library/schemas';
import {
    countCollectionAlbums,
    filterAndSortCollectionEntries,
    parseCollectionBrowseState,
    serializeCollectionBrowseState,
    type CollectionBrowseState,
} from '@/library/collection-browsing';

const albumId = '00000000-0000-4000-8000-000000000001';
const deluxeId = '00000000-0000-4000-8000-000000000002';

const library: SavedAlbum[] = [
    {
        id: albumId,
        title: 'Northbound',
        artist: 'Aster',
        year: null,
        credits: [],
        formats: ['cd'],
        hasUnknownFormat: false,
        dateAdded: '2026-03-01T10:00:00.000Z',
    },
    {
        id: albumId,
        title: 'Northbound',
        artist: 'Aster',
        year: null,
        credits: [],
        formats: ['vinyl'],
        hasUnknownFormat: true,
        editionId: deluxeId,
        editionName: 'Deluxe',
        dateAdded: '2026-03-05T10:00:00.000Z',
    },
    {
        id: '00000000-0000-4000-8000-000000000003',
        title: 'Southbound',
        artist: 'Boreal',
        year: null,
        credits: [],
        formats: ['digital'],
        hasUnknownFormat: false,
        dateAdded: null,
    },
];

const wishlist: WishedAlbum[] = [
    {
        id: albumId,
        title: 'Northbound',
        artist: 'Aster',
        year: null,
        credits: [],
        formats: [],
        editionName: 'Any format',
    },
    {
        id: albumId,
        title: 'Northbound',
        artist: 'Aster',
        year: null,
        credits: [],
        formats: ['cd'],
        editionName: 'Compact edition',
    },
];

test('format and text filters keep only matching editions and include any-format wishes', () => {
    assert.deepEqual(
        filterAndSortCollectionEntries(library, {
            format: 'vinyl',
            query: 'delux',
            sort: 'title',
        }).map((entry) => entry.editionName),
        ['Deluxe'],
    );
    assert.deepEqual(
        filterAndSortCollectionEntries(
            wishlist,
            {
                format: 'vinyl',
                query: '',
                sort: 'title',
            },
            'wishlist',
        ).map((entry) => entry.editionName),
        ['Any format'],
    );
    assert.deepEqual(
        filterAndSortCollectionEntries(library, {
            format: 'unknown',
            query: '',
            sort: 'title',
        }).map((entry) => entry.editionName),
        ['Deluxe'],
    );
});

test('searching an album or artist includes the album and all its editions', () => {
    const matches = filterAndSortCollectionEntries(library, {
        format: 'all',
        query: 'aster',
        sort: 'title',
    });
    assert.deepEqual(
        matches.map((entry) => entry.editionName ?? 'Standard'),
        ['Standard', 'Deluxe'],
    );
    assert.equal(countCollectionAlbums(library), 2);
    assert.equal(countCollectionAlbums(matches), 1);
    assert.deepEqual(
        filterAndSortCollectionEntries(library, {
            format: 'all',
            query: 'nonexistent',
            sort: 'title',
        }),
        [],
    );
});

test('sorts by newest matching edition date and places unknown dates last', () => {
    const entries = [
        ...library,
        {
            ...library[2]!,
            id: '00000000-0000-4000-8000-000000000004',
            title: 'Between',
            artist: 'Aster',
            dateAdded: '2026-03-03T10:00:00.000Z',
        },
    ];
    assert.deepEqual(
        filterAndSortCollectionEntries(entries, {
            format: 'all',
            query: '',
            sort: 'dateAdded',
        })
            .filter(
                (entry, index, result) =>
                    result.findIndex(
                        (candidate) => candidate.id === entry.id,
                    ) === index,
            )
            .map((entry) => entry.title),
        ['Northbound', 'Between', 'Southbound'],
    );
    assert.deepEqual(
        filterAndSortCollectionEntries(library, {
            format: 'all',
            query: '',
            sort: 'artist',
        }).map((entry) => entry.title),
        ['Northbound', 'Northbound', 'Southbound'],
    );
});

test('combines duplicate persisted entries for one Edition without losing dates or any-Format wishes', () => {
    const duplicates: SavedAlbum[] = [
        { ...library[0]!, formats: ['cd'], dateAdded: null },
        {
            ...library[0]!,
            formats: ['vinyl'],
            dateAdded: '2026-03-05T10:00:00.000Z',
        },
    ];
    const combined = filterAndSortCollectionEntries(duplicates, {
        format: 'all',
        query: '',
        sort: 'title',
    });
    assert.equal(combined.length, 1);
    assert.deepEqual(combined[0]?.formats, ['cd', 'vinyl']);
    assert.equal(combined[0]?.dateAdded, '2026-03-05T10:00:00.000Z');

    const duplicateWishes: WishedAlbum[] = [
        { ...wishlist[0]!, formats: [] },
        { ...wishlist[0]!, formats: ['cd'] },
    ];
    const combinedWish = filterAndSortCollectionEntries(
        duplicateWishes,
        { format: 'vinyl', query: '', sort: 'title' },
        'wishlist',
    );
    assert.equal(combinedWish.length, 1);
    assert.deepEqual(combinedWish[0]?.formats, []);
});

test('browse state round-trips through shareable query parameters and rejects invalid values', () => {
    const state: CollectionBrowseState = {
        format: 'vinyl',
        query: 'blue note',
        sort: 'dateAdded',
    };
    const encoded = serializeCollectionBrowseState(state);
    assert.equal(encoded, '?format=vinyl&q=blue+note&sort=dateAdded');
    assert.deepEqual(
        parseCollectionBrowseState(new URLSearchParams(encoded)),
        state,
    );
    assert.deepEqual(
        parseCollectionBrowseState(
            new URLSearchParams('format=streaming&q=x&sort=invalid'),
        ),
        { format: 'all', query: 'x', sort: 'title' },
    );
    assert.deepEqual(
        parseCollectionBrowseState(
            new URLSearchParams('format=unknown'),
            'wishlist',
        ),
        { format: 'all', query: '', sort: 'title' },
    );
    assert.equal(
        parseCollectionBrowseState(new URLSearchParams(`q=${'x'.repeat(501)}`))
            .query,
        '',
    );
});

/** An Album wished for as such, in its Standard edition and in a Deluxe one. */
const albumWished: WishedAlbum[] = [
    {
        ...wishlist[0]!,
        formats: ['cd'],
        editionName: undefined,
        dateAdded: '2026-03-01T10:00:00.000Z',
    },
    {
        ...wishlist[0]!,
        formats: ['digital'],
        editionId: deluxeId,
        editionName: 'Deluxe',
        dateAdded: '2026-03-02T10:00:00.000Z',
    },
    {
        ...wishlist[0]!,
        formats: ['vinyl'],
        editionName: undefined,
        anyEdition: true,
        dateAdded: '2026-03-09T10:00:00.000Z',
    },
];

test('an Album wish is listed first and apart from the wish for the Standard edition', () => {
    const shown = (
        entries: WishedAlbum[],
        state: Partial<CollectionBrowseState> = {},
    ) =>
        filterAndSortCollectionEntries(
            entries,
            { format: 'all', query: '', sort: 'title', ...state },
            'wishlist',
        ).map((entry) => [
            entry.title,
            entry.anyEdition ? 'any' : (entry.editionName ?? 'Standard'),
            entry.formats,
        ]);
    const title = 'Northbound';
    const any = [title, 'any', ['vinyl']];
    const standard = [title, 'Standard', ['cd']];
    const deluxe = [title, 'Deluxe', ['digital']];

    assert.deepEqual(shown(albumWished), [any, standard, deluxe]);
    assert.equal(countCollectionAlbums(albumWished), 1);
    // The Format and text filters include it.
    assert.deepEqual(shown(albumWished, { format: 'vinyl' }), [any]);
    assert.deepEqual(shown(albumWished, { format: 'cd' }), [standard]);
    assert.deepEqual(shown(albumWished, { query: 'any edition' }), [any]);
    const [first, second, wish] = albumWished;
    assert.deepEqual(
        shown([first!, second!, { ...wish!, formats: [] }], { format: 'cd' }),
        [[title, 'any', []], standard],
    );
    // Its date sorts the Album.
    const later: WishedAlbum = {
        ...library[2]!,
        dateAdded: '2026-03-05T10:00:00.000Z',
    };
    assert.deepEqual(
        shown([later, ...albumWished], { sort: 'dateAdded' }).map(
            ([name]) => name,
        ),
        [title, title, title, later.title],
    );
});
