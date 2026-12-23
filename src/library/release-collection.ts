import type { EditionSelection } from '@/library/schemas';

export type CollectionList = 'library' | 'wishlist';

/** The name of each collection list, as the UI shows it. */
export const collectionListLabels = {
    library: 'Library',
    wishlist: 'Wishlist',
} as const satisfies Record<CollectionList, string>;

/** The parts of an Album's Edition selections that name exact Releases. */
export type ReleaseSelections = {
    libraryReleaseIds: readonly string[];
    wishlistReleaseIds: readonly string[];
    editions: readonly EditionSelection[];
};

/**
 * Whether the exact Release is in the Library and in the Wishlist, and
 * whether its Wishlist actions are open: a Release in the Library cannot be
 * wished for, though a wish saved before that rule can still be removed.
 */
export function releaseCollectionState(
    selections: ReleaseSelections,
    releaseId: string,
) {
    const library = selections.libraryReleaseIds.includes(releaseId);
    const wishlist = selections.wishlistReleaseIds.includes(releaseId);
    return { library, wishlist, canWish: !library || wishlist };
}

/**
 * How a Release row removes the exact Release from a list. Removing from the
 * Library deletes Copies, so it is a deliberate step in the collection
 * dialog. An exact-Release wish has no details of its own, so it is removed
 * directly, unless it is the Album's last collection entry, whose removal
 * may delete the Album's local metadata and so is confirmed in the dialog.
 */
export function removeReleaseAction(
    list: CollectionList,
    selections: ReleaseSelections,
): 'dialog' | 'direct' {
    if (list === 'library') return 'dialog';
    const entries = selections.editions.reduce(
        (total, edition) =>
            total + edition.libraryCount + edition.wishlistCount,
        0,
    );
    return entries > 1 ? 'direct' : 'dialog';
}
