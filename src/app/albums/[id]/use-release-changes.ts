import { useState } from 'react';
import type { Album } from '@/catalog/musicbrainz-albums';
import { notifyError, useToasts } from '@/app/toasts';
import {
    collectionListLabels,
    releaseCollectionState,
    type CollectionList,
} from '@/library/release-collection';
import type { CollectionEntry, WishTarget } from '@/library/schemas';
import type {
    ReleaseCollection,
    RowRelease,
} from './release-collection-context';
import {
    albumDetails,
    loadSelections,
    readSelections,
    sendSelections,
    sendWish,
    type Fulfilled,
} from './selection-requests';
import type { LibraryDraft } from './use-library-draft';
import type { SavedSelections, ShowOwn } from './use-saved-selections';

const releaseTarget = ({ id }: RowRelease): WishTarget => ({
    type: 'release',
    releaseId: id,
});

/**
 * The changes of one exact Release, which the Release rows make and, for a
 * move, the Library dialog too: gives what `ReleaseCollectionContext` provides.
 */
export function useReleaseChanges({
    album,
    ownPath,
    selections,
    draft,
    busy,
    savingWish,
    showOwn,
    notifySaved,
    openLibrary,
}: {
    album: Album;
    ownPath: string;
    selections: SavedSelections;
    draft: LibraryDraft;
    /** Whether a change of the Library is being saved. */
    busy: boolean;
    savingWish: boolean;
    showOwn: ShowOwn;
    notifySaved: (message: string, fulfilled: Fulfilled | null) => void;
    /** Opens the Library dialog for an Edition at one of its Releases. */
    openLibrary: (
        editionId: string | null,
        trigger: HTMLElement | null,
        releaseId: string,
    ) => void;
}): ReleaseCollection {
    const notify = useToasts();
    const { saved, loading, error, statusUnknown, inTurn } = selections;
    const [rowPending, setRowPending] =
        useState<ReleaseCollection['pending']>(null);
    const [rowErrors, setRowErrors] = useState<Record<string, string>>({});
    // The Release whose entries are being moved here from another Album.
    const [moving, setMoving] = useState<string | null>(null);
    const [moveErrors, setMoveErrors] = useState<Record<string, string>>({});

    /**
     * Sends a change that a Release row made to one exact Release. It names
     * only that Release, so the server keeps every other selection as saved.
     */
    async function saveRowChange(
        list: CollectionList,
        releaseId: string,
        send: () => Promise<Response>,
        done: string,
        failure: string,
    ) {
        setRowPending({ list, releaseId });
        setRowErrors(({ [releaseId]: _previous, ...rest }) => rest);
        setMoveErrors(({ [releaseId]: _previous, ...rest }) => rest);
        await inTurn(async () => {
            try {
                const data = await readSelections(await send());
                showOwn(data, (entry) => entry.releaseId === releaseId);
                notifySaved(done, data.fulfilled);
            } catch (caught) {
                const message = notifyError(notify, caught, failure);
                setRowErrors((current) => ({
                    ...current,
                    [releaseId]: message,
                }));
            } finally {
                setRowPending(null);
            }
        });
    }

    /**
     * Moves the Release's Copies and wish here from the Albums that listed it
     * before. It is saved at once, also in the dialog, whose other unsaved
     * choices stay: the move changes no Edition of this Album. The dialog can be
     * closed meanwhile, and a draft started since is left alone.
     */
    async function moveEntriesHere(release: RowRelease) {
        const fitDraft = draft.awaitMove(release);
        setMoving(release.id);
        setMoveErrors(({ [release.id]: _previous, ...rest }) => rest);
        const own = (entry: CollectionEntry) => entry.releaseId === release.id;
        await inTurn(async () => {
            try {
                try {
                    showOwn(
                        await readSelections(
                            await sendSelections(album.id, 'POST', {
                                releaseId: release.id,
                            }),
                        ),
                        own,
                    );
                } catch (caught) {
                    // The answer to a finished move may be lost, and the entry may
                    // be gone, so what is saved now is shown.
                    const current = await loadSelections(album.id).catch(
                        () => null,
                    );
                    if (!current) throw caught;
                    showOwn(current, own);
                    const state = releaseCollectionState(current, release.id);
                    if (state.elsewhere || !(state.library || state.wishlist))
                        throw caught;
                }
                fitDraft();
                notify(`${release.title} moved to this Album.`);
            } catch (caught) {
                const message = notifyError(
                    notify,
                    caught,
                    `${release.title} could not be moved to this Album. Please retry.`,
                );
                setMoveErrors((current) => ({
                    ...current,
                    [release.id]: message,
                }));
            } finally {
                setMoving(null);
            }
        });
    }

    return {
        available:
            !loading &&
            !error &&
            !statusUnknown &&
            !rowPending &&
            !moving &&
            !savingWish,
        // A dialog's error does not stop a move.
        canMove:
            !loading &&
            !busy &&
            !statusUnknown &&
            !rowPending &&
            !moving &&
            !savingWish,
        moving,
        moveErrors,
        move: (release) => void moveEntriesHere(release),
        ownPath,
        state: (releaseId) => releaseCollectionState(saved, releaseId),
        pending: rowPending,
        errors: rowErrors,
        add(list, release) {
            if (release.editionId === null) return;
            void saveRowChange(
                list,
                release.id,
                () =>
                    list === 'library'
                        ? sendSelections(album.id, 'PATCH', {
                              list,
                              action: 'add',
                              releaseId: release.id,
                              album: albumDetails(album),
                          })
                        : sendWish(album.id, 'PUT', {
                              target: releaseTarget(release),
                              album: albumDetails(album),
                          }),
                `${release.title} added to ${collectionListLabels[list]}.`,
                `${release.title} could not be added to ${collectionListLabels[list]}. Please retry.`,
            );
        },
        editLibrary(release, trigger) {
            openLibrary(release.editionId, trigger, release.id);
        },
        removeWish(release) {
            void saveRowChange(
                'wishlist',
                release.id,
                () =>
                    sendWish(album.id, 'DELETE', {
                        target: releaseTarget(release),
                    }),
                `${release.title} removed from Wishlist.`,
                `${release.title} could not be removed from Wishlist. Please retry.`,
            );
        },
    };
}
