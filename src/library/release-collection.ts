import type { z } from 'zod';
import type {
    EditionSelection,
    editionSelectionsChangeSchema,
} from '@/library/schemas';

type EditionSelectionsChange = z.infer<typeof editionSelectionsChangeSchema>;

export type CollectionList = 'library' | 'wishlist';

/** The parts of an Album's Edition selections that name exact Releases. */
export type ReleaseSelections = {
    libraryReleaseIds: readonly string[];
    wishlistReleaseIds: readonly string[];
    editions: readonly EditionSelection[];
};

/** Whether the exact Release is in the Library and in the Wishlist. */
export function releaseCollectionState(
    selections: ReleaseSelections,
    releaseId: string,
) {
    return {
        library: selections.libraryReleaseIds.includes(releaseId),
        wishlist: selections.wishlistReleaseIds.includes(releaseId),
    };
}

/**
 * The Edition-level selections of a list as they are saved. Saving replaces
 * them, so a change that only adds or removes an exact Release sends them
 * unchanged.
 */
function savedEditionSelections(
    list: CollectionList,
    editions: readonly EditionSelection[],
): EditionSelectionsChange['selections'] {
    return editions.flatMap((edition) => {
        const formats =
            list === 'library'
                ? edition.libraryFormats
                : edition.wishlistFormats;
        return formats === null
            ? []
            : [
                  {
                      editionId: edition.id,
                      formats: [...formats],
                      releaseIds: [],
                      removeWishReleaseIds: [],
                  },
              ];
    });
}

/**
 * The selections change that adds the exact Release to a list and keeps
 * everything else saved. Null when the Release is not in an Edition yet,
 * since a saved Release belongs to an Edition.
 */
export function addReleaseChange(
    list: CollectionList,
    selections: ReleaseSelections,
    release: { id: string; editionId: string | null },
): EditionSelectionsChange | null {
    const { editionId } = release;
    if (editionId === null) return null;
    const saved = savedEditionSelections(list, selections.editions);
    const inEdition = saved.find(
        (selection) => selection.editionId === editionId,
    );
    if (inEdition) inEdition.releaseIds.push(release.id);
    else {
        const index = selections.editions.findIndex(
            (edition) => edition.id === editionId,
        );
        // Kept in Edition order, after the saved Editions before it.
        const at = saved.filter(
            (selection) =>
                selections.editions.findIndex(
                    (edition) => edition.id === selection.editionId,
                ) < index,
        ).length;
        saved.splice(at, 0, {
            editionId,
            formats: null,
            releaseIds: [release.id],
            removeWishReleaseIds: [],
        });
    }
    return { list, removeReleaseIds: [], selections: saved };
}

/** The selections change that removes the exact Release from the Wishlist. */
export function removeWishChange(
    selections: ReleaseSelections,
    releaseId: string,
): EditionSelectionsChange {
    return {
        list: 'wishlist',
        removeReleaseIds: [releaseId],
        selections: savedEditionSelections('wishlist', selections.editions),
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
