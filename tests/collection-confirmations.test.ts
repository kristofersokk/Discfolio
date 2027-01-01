import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
    discardConfirmation,
    draftRemovalConfirmation,
    scopedRemovalConfirmation,
    type DraftChoices,
} from '@/library/collection-confirmations';
import {
    catalogReleaseSchema,
    editionSelectionsResponseSchema,
    type EditionSelection,
    type OwnedFormat,
} from '@/library/schemas';

const id = (value: number) =>
    `00000000-0000-4000-8000-${String(value).padStart(12, '0')}`;

const editionId = { standard: id(1), expanded: id(2), deluxe: id(3) };

function edition(
    name: string,
    of: string,
    values: Partial<EditionSelection> = {},
): EditionSelection {
    return editionSelectionsResponseSchema.shape.editions.element.parse({
        id: of,
        kind: 'named',
        name,
        derivedName: name,
        formats: [],
        libraryFormats: null,
        wishlistFormats: null,
        libraryCopyCount: 0,
        ...values,
    });
}

function release(
    value: number,
    of: string,
    values: Record<string, unknown> = {},
) {
    return catalogReleaseSchema.parse({
        id: id(value),
        title: `Release ${value}`,
        status: null,
        date: null,
        country: null,
        formats: [],
        uncertain: false,
        editionId: of,
        ...values,
    });
}

const german = release(11, editionId.expanded, {
    date: '1985-03-01',
    country: 'DE',
    formats: ['cd'],
});
const british = release(12, editionId.expanded, {
    date: '1985',
    country: 'GB',
    formats: ['cd'],
});
const european = release(13, editionId.standard, {
    date: '2016',
    country: 'XE',
    formats: ['digital'],
    discs: [
        {
            position: 1,
            format: 'Digital Media',
            title: null,
            trackCount: null,
        },
    ],
});
const releases = [german, british, european];

/** A Copy, whose id ends in a number of its own. */
const copy = (
    number: number,
    releaseId: string | null,
    formats: OwnedFormat[],
) => ({ id: id(200 + number), releaseId, formats });
const copyIds = (...numbers: number[]) =>
    numbers.map((number) => id(200 + number));

const editions = [
    edition('Standard edition', editionId.standard, {
        copies: [copy(1, european.id, ['digital'])],
        wishlistFormats: [],
        wishlistCount: 1,
    }),
    edition('Deluxe edition', editionId.deluxe, {
        libraryFormats: ['vinyl'],
        copies: [copy(2, null, ['vinyl'])],
    }),
    edition('Expanded edition (+1 track)', editionId.expanded, {
        libraryFormats: ['cd', 'digital'],
        copies: [
            copy(3, null, ['digital']),
            copy(4, null, ['cd']),
            copy(5, german.id, ['cd']),
            copy(6, british.id, ['cd']),
            copy(7, british.id, ['cd']),
        ],
        wishlistCount: 2,
    }),
];

function choices(of: string, values: Partial<DraftChoices> = {}): DraftChoices {
    return {
        editionId: of,
        name: editions.find((item) => item.id === of)?.name ?? '',
        selected: false,
        formats: [],
        removeWish: false,
        removeWishReleaseIds: [],
        releaseIds: [],
        includeUnspecified: false,
        ...values,
    };
}

const kept = 'Kept: the Album’s details and your Edition corrections.';

test('removing an Album’s or Edition’s Copies lists each Edition with its Copies and Formats', () => {
    assert.deepEqual(scopedRemovalConfirmation(editions), {
        title: 'Remove from Library',
        rows: [
            'Standard edition · 1 Copy: Digital',
            'Deluxe edition · 1 Copy: Vinyl/LP',
            'Expanded edition (+1 track) · 5 Copies: CD, Digital',
        ],
        note: kept,
        cancel: 'Cancel',
        confirm: 'Remove 7 Copies',
        copyIds: copyIds(1, 2, 3, 4, 5, 6, 7),
    });
    const one = scopedRemovalConfirmation([editions[0]!]);
    assert.equal(one.confirm, 'Remove 1 Copy');
    assert.deepEqual(one.copyIds, copyIds(1));
});

test('a Copy whose Formats are unknown is counted without them', () => {
    const { rows } = scopedRemovalConfirmation([
        edition('Standard edition', editionId.standard, {
            copies: [copy(8, id(99), [])],
        }),
    ]);
    assert.deepEqual(rows, ['Standard edition · 1 Copy']);
});

const unchanged = [
    choices(editionId.standard),
    choices(editionId.deluxe, { selected: true, formats: ['vinyl'] }),
    choices(editionId.expanded, { selected: true, formats: ['cd', 'digital'] }),
];

function draftRemoval(draft: DraftChoices[], removedReleaseIds: string[] = []) {
    return draftRemovalConfirmation({
        editions,
        draft,
        removedReleaseIds,
        releases,
        releaseDates: new Map([[german.id, 'March 1985']]),
    });
}

test('a save that removes nothing needs no confirmation', () => {
    assert.equal(draftRemoval(unchanged), null);
});

test('a save that removes one Edition’s Releases lists them, with each Copy counted', () => {
    const removal = draftRemoval(unchanged, [british.id, german.id]);
    assert.deepEqual(removal?.rows, [
        'March 1985 · Germany · CD',
        '1985 · United Kingdom · CD · 2 Copies',
    ]);
    assert.equal(removal?.confirm, 'Remove 3 Copies');
    assert.deepEqual(removal?.copyIds, copyIds(5, 6, 7));
});

test('a save that removes Releases of several Editions names the Edition of each', () => {
    assert.deepEqual(draftRemoval(unchanged, [german.id, european.id])?.rows, [
        'Standard edition · 2016 · Europe · Digital Media',
        'Expanded edition (+1 track) · March 1985 · Germany · CD',
    ]);
});

test('a save that deselects Editions and Formats and removes Releases lists everything once', () => {
    const removal = draftRemoval(
        [
            unchanged[0]!,
            choices(editionId.deluxe, { formats: ['vinyl'] }),
            choices(editionId.expanded, { selected: true, formats: ['cd'] }),
        ],
        [german.id],
    );
    assert.deepEqual(removal, {
        title: 'Remove from Library',
        rows: [
            'Deluxe edition · 1 Copy: Vinyl/LP',
            'Expanded edition (+1 track) · 1 Copy: Digital',
            'Expanded edition (+1 track) · March 1985 · Germany · CD',
        ],
        note: kept,
        cancel: 'Cancel',
        confirm: 'Remove 3 Copies',
        copyIds: copyIds(2, 3, 5),
    });
});

test('a save counts every Copy with a deselected Format', () => {
    const removal = draftRemovalConfirmation({
        editions: [
            edition('Standard edition', editionId.standard, {
                copies: [
                    copy(9, null, ['cd']),
                    copy(10, null, ['cd']),
                    copy(11, null, ['vinyl']),
                ],
            }),
        ],
        draft: [
            choices(editionId.standard, { selected: true, formats: ['vinyl'] }),
        ],
        removedReleaseIds: [],
        releases,
        releaseDates: new Map(),
    });
    assert.deepEqual(removal?.rows, ['Standard edition · 2 Copies: CD']);
    assert.equal(removal?.confirm, 'Remove 2 Copies');
    assert.deepEqual(removal?.copyIds, copyIds(9, 10));
});

test('a Release without a date, country or Format is listed by its title', () => {
    const bare = release(14, editionId.standard);
    const removal = draftRemovalConfirmation({
        editions: [
            edition('Standard edition', editionId.standard, {
                copies: [copy(12, bare.id, [])],
            }),
        ],
        draft: [],
        removedReleaseIds: [bare.id],
        releases: [bare],
        releaseDates: new Map(),
    });
    assert.deepEqual(removal?.rows, ['Release 14']);
});

function discarded(
    draft: DraftChoices[],
    removedReleaseIds: string[] = [],
    initial = unchanged,
) {
    return discardConfirmation({
        initial,
        draft,
        removedReleaseIds,
        releases,
        releaseDates: new Map([[german.id, '1985']]),
    });
}

test('discarding lists added, removed and changed Editions', () => {
    assert.deepEqual(
        discarded([
            choices(editionId.standard, {
                selected: true,
                formats: ['vinyl', 'cd'],
            }),
            choices(editionId.deluxe, { formats: ['vinyl'] }),
            choices(editionId.expanded, {
                selected: true,
                formats: ['cd', 'vinyl'],
            }),
        ]),
        {
            title: 'Discard unsaved changes',
            rows: [
                'Standard edition: added, Vinyl/LP, CD',
                'Deluxe edition: removed',
                'Expanded edition (+1 track): Vinyl/LP added, Digital removed',
            ],
            note: 'These choices have not been saved.',
            cancel: 'Keep editing',
            confirm: 'Discard changes',
        },
    );
});

test('discarding lists chosen and removed Releases and wishes to remove', () => {
    assert.deepEqual(
        discarded(
            [
                // Switched on only to reach its Releases.
                choices(editionId.standard, {
                    selected: true,
                    releaseIds: [european.id],
                }),
                choices(editionId.deluxe, {
                    selected: true,
                    formats: ['vinyl'],
                    removeWish: true,
                }),
                choices(editionId.expanded, {
                    selected: true,
                    formats: ['cd', 'digital'],
                    removeWishReleaseIds: [british.id],
                }),
            ],
            [german.id],
        )?.rows,
        [
            'Standard edition · 2016 · Europe · Digital Media: added',
            'Deluxe edition: removed from Wishlist',
            'Expanded edition (+1 track) · 1985 · Germany · CD: removed',
            'Expanded edition (+1 track) · 1985 · United Kingdom · CD: removed from Wishlist',
        ],
    );
});

test('nothing is discarded when the choices are back as they were', () => {
    assert.equal(
        discarded([
            // Formats chosen before the Edition was switched off again.
            choices(editionId.standard, { formats: ['cd'] }),
            unchanged[1]!,
            choices(editionId.expanded, {
                selected: true,
                formats: ['digital', 'cd'],
            }),
        ]),
        null,
    );
});
