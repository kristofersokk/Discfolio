import { useEffect, useState } from 'react';
import { requestCollectionCountRefresh } from '@/app/collection-counts';
import { notifyError, useToasts } from '@/app/toasts';
import type { CollectionEntry } from '@/library/schemas';
import { loadSelections, type Selections } from './selection-requests';
import { useChangeQueue } from './use-change-queue';

const nothingSaved: Selections = {
    hasLibrary: false,
    hasWishlist: false,
    albumWishFormats: null,
    libraryReleaseIds: [],
    libraryReleaseCopyCounts: [],
    wishlistReleaseIds: [],
    entries: [],
    fulfilled: null,
    releasesElsewhere: [],
    editions: [],
};

/**
 * Shows the answer to a change of this page. `own` tells which entries it was
 * about: an open draft takes them over, and stays outdated by any others.
 */
export type ShowOwn = (
    data: Selections,
    own: (entry: CollectionEntry) => boolean,
) => void;

export type SavedSelections = ReturnType<typeof useSavedSelections>;

/**
 * The Album's selections as they are saved: loads them, again when
 * `editionRevision` changes, and shows the answers to changes. Every change runs
 * `inTurn`. `error` says why the selections, or a change of the Library, failed;
 * the actions on the collection wait until it is gone.
 */
export function useSavedSelections(albumId: string, editionRevision: number) {
    const notify = useToasts();
    const inTurn = useChangeQueue();
    const [saved, setSaved] = useState(nothingSaved);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [attempt, setAttempt] = useState(0);
    const [statusUnknown, setStatusUnknown] = useState(false);

    useEffect(() => {
        const controller = new AbortController();
        void inTurn(async () => {
            try {
                const data = await loadSelections(albumId, {
                    signal: controller.signal,
                });
                if (!controller.signal.aborted) setSaved(data);
            } catch (caught) {
                if (!controller.signal.aborted) {
                    const message = notifyError(
                        notify,
                        caught,
                        'Editions could not be loaded. Please retry.',
                    );
                    setError(message);
                }
            } finally {
                if (!controller.signal.aborted) setLoading(false);
            }
        });
        return () => controller.abort();
    }, [albumId, attempt, editionRevision, inTurn, notify]);

    /** Shows the selections after a change, and refreshes the navigation counts. */
    function show(data: Selections) {
        setSaved(data);
        requestCollectionCountRefresh();
    }

    return {
        saved,
        loading,
        error,
        setError,
        /** Whether a save may or may not have worked, until the page reloads. */
        statusUnknown,
        setStatusUnknown,
        inTurn,
        show,
        /** Loads and shows the current selections, or resolves to null. */
        async showCurrent() {
            try {
                const current = await loadSelections(albumId);
                show(current);
                return current;
            } catch {
                return null;
            }
        },
        /** Loads the selections again after an error. */
        retry() {
            setLoading(true);
            setError('');
            setAttempt((value) => value + 1);
        },
        retried: attempt > 0,
    };
}
