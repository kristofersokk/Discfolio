import assert from 'node:assert/strict';
import { test } from 'node:test';
import { unlistedEditionNote } from '@/library/edition-presentation';

test('the note on an Edition without listed Releases names what it is kept for', () => {
    for (const [libraryCount, wishlistCount, kept] of [
        [1, 0, 'Copy'],
        [2, 0, 'Copies'],
        [0, 1, 'wish'],
        [0, 2, 'wishes'],
        [1, 2, 'Copy and wishes'],
    ] as const)
        assert.equal(
            unlistedEditionNote({ libraryCount, wishlistCount }),
            `Kept for your ${kept}: its Releases are no longer listed.`,
        );
});
