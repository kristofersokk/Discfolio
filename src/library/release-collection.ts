import type {
    AlbumLink,
    EditionSelection,
    ReleaseElsewhere,
} from '@/library/schemas';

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
    /** The Releases that Copies and wishes in other Albums name. */
    releasesElsewhere: readonly (ReleaseElsewhere & { releaseId: string })[];
    editions: readonly EditionSelection[];
};

const albumNames = new Intl.ListFormat('en-GB');

/**
 * Where other Albums hold a Release's Copies and wishes, as text and links:
 * "In your Library under " and the Album. Two old Albums, or a Copy and a wish
 * together, are named in one sentence.
 */
export function releaseElsewhereParts({
    library,
    wishlist,
}: ReleaseElsewhere): (string | AlbumLink)[] {
    const names = (albums: readonly AlbumLink[]) => {
        let next = 0;
        return albumNames
            .formatToParts(albums.map(({ title }) => title))
            .map(({ type, value }) =>
                type === 'element' ? albums[next++]! : value,
            );
    };
    const sameAlbums =
        library.length === wishlist.length &&
        library.every(({ id }) => wishlist.some((album) => album.id === id));
    if (sameAlbums)
        return [
            'In your Library and on your Wishlist under ',
            ...names(library),
        ];
    return [
        ...(library.length
            ? ['In your Library under ', ...names(library)]
            : []),
        ...(wishlist.length
            ? [
                  library.length
                      ? ' and on your Wishlist under '
                      : 'On your Wishlist under ',
                  ...names(wishlist),
              ]
            : []),
    ];
}

/** `releaseElsewhereParts` as plain text. */
export function releaseElsewhereText(elsewhere: ReleaseElsewhere): string {
    return releaseElsewhereParts(elsewhere)
        .map((part) => (typeof part === 'string' ? part : part.title))
        .join('');
}

/**
 * Whether the exact Release is in the Library and in the Wishlist, where other
 * Albums hold it, and why each list's action is blocked, or null when it is
 * open. A Release in the Library cannot be wished for, and one that another
 * Album holds is moved here instead of added. An entry this Album has, such as
 * a wish saved before those rules, can always be removed.
 */
export function releaseCollectionState(
    selections: ReleaseSelections,
    releaseId: string,
) {
    const library = selections.libraryReleaseIds.includes(releaseId);
    const wishlist = selections.wishlistReleaseIds.includes(releaseId);
    const elsewhere =
        selections.releasesElsewhere.find(
            (entry) => entry.releaseId === releaseId,
        ) ?? null;
    const movable = elsewhere && releaseElsewhereText(elsewhere);
    return {
        library,
        wishlist,
        elsewhere,
        blocked: {
            library: library ? null : movable,
            wishlist: wishlist
                ? null
                : library
                  ? 'Already in your Library'
                  : movable,
        } satisfies Record<CollectionList, string | null>,
    };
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
