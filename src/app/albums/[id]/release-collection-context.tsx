'use client';

import { createContext, useContext } from 'react';
import type { CatalogRelease } from '@/library/schemas';
import type {
    CollectionList,
    releaseCollectionState,
} from '@/library/release-collection';

/** What a Release row's collection actions need to know about its Release. */
export type RowRelease = Pick<CatalogRelease, 'id' | 'title' | 'editionId'>;

/**
 * What the Release rows need from the Album's collection: whether each exact
 * Release is in the Library and Wishlist, and the actions on it. The Edition
 * selections provide it, since they own the collection dialog.
 */
export type ReleaseCollection = {
    /** False while the selections load, after they fail, or during an action. */
    available: boolean;
    state: (releaseId: string) => ReturnType<typeof releaseCollectionState>;
    /**
     * The row action that is saving, for the Spinner on its button or, on
     * phones, on the Release menu's.
     */
    pending: { list: CollectionList; releaseId: string } | null;
    /** A failed row action's message, shown in that row. */
    errors: Readonly<Record<string, string>>;
    /** Whether a move can start: nothing else is loading or being saved. */
    canMove: boolean;
    /** The Release whose entries are being moved here from another Album. */
    moving: string | null;
    /** A failed move's message, shown with that Release. */
    moveErrors: Readonly<Record<string, string>>;
    /** Moves the Release's Copies and wish here from other Albums at once. */
    move: (release: RowRelease) => void;
    /** The path of this Album page, for the back link of a linked Album. */
    ownPath: string;
    add: (list: CollectionList, release: RowRelease) => void;
    /** Opens the collection dialog at the Release, where it can be removed. */
    edit: (
        list: CollectionList,
        release: RowRelease,
        trigger: HTMLElement | null,
    ) => void;
    /** Removes the Release: directly where that is safe, else in the dialog. */
    remove: (
        list: CollectionList,
        release: RowRelease,
        trigger: HTMLElement | null,
    ) => void;
};

export const ReleaseCollectionContext = createContext<ReleaseCollection | null>(
    null,
);

export function useReleaseCollection() {
    const collection = useContext(ReleaseCollectionContext);
    if (!collection)
        throw new Error(
            'useReleaseCollection needs the Edition selections around it.',
        );
    return collection;
}
