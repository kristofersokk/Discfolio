'use client';

import { useEffect, useState, type MouseEvent } from 'react';
import {
    readLibrary,
    readLibraryResponse,
    readWishlist,
} from './library-response';
import { request } from './request';
import { Button } from '@/components/atoms/button';
import { collectionListLabels } from '@/library/release-collection';
import type { SavedAlbum, WishedAlbum } from '@/library/schemas';

type SavedList<T> = {
    /** The Albums at the last successful load, also while it loads again. */
    items: T[];
    pending: boolean;
    error: string;
};
type SavedAlbums = {
    library: SavedList<SavedAlbum>;
    wishlist: SavedList<WishedAlbum>;
};

/** What loaded last, for the next page that shows it. */
const known: { library: SavedAlbum[]; wishlist: WishedAlbum[] } = {
    library: [],
    wishlist: [],
};

/**
 * Loads which Albums are in the Library and on the Wishlist, for a page that
 * lists other Albums too, and again for each new `attempt`. Until the first load
 * there are no items; after that a later load, or its failure, keeps the last
 * ones, so that a page does not change twice when it is returned to.
 */
export function useSavedAlbums(attempt: number): SavedAlbums {
    const [library, setLibrary] = useState<SavedAlbums['library']>(() => ({
        items: known.library,
        pending: true,
        error: '',
    }));
    const [wishlist, setWishlist] = useState<SavedAlbums['wishlist']>(() => ({
        items: known.wishlist,
        pending: true,
        error: '',
    }));
    useEffect(() => {
        const controller = new AbortController();
        async function load<T>(
            list: 'library' | 'wishlist',
            read: (value: unknown) => T[],
            last: T[],
            loaded: (items: T[]) => void,
            set: (value: SavedList<T>) => void,
        ) {
            set({ items: last, pending: true, error: '' });
            const label = collectionListLabels[list];
            try {
                const response = await request(
                    `/api/${list}`,
                    controller.signal,
                    `${label} request failed. Please retry.`,
                );
                const items = read(await readLibraryResponse(response, label));
                if (controller.signal.aborted) return;
                loaded(items);
                set({ items, pending: false, error: '' });
            } catch (caught) {
                if (controller.signal.aborted) return;
                set({
                    items: last,
                    pending: false,
                    error:
                        caught instanceof Error
                            ? caught.message
                            : 'Saved albums could not be loaded. Please retry.',
                });
            }
        }
        void load(
            'library',
            readLibrary,
            known.library,
            (items) => {
                known.library = items;
            },
            setLibrary,
        );
        void load(
            'wishlist',
            readWishlist,
            known.wishlist,
            (items) => {
                known.wishlist = items;
            },
            setWishlist,
        );
        return () => controller.abort();
    }, [attempt]);
    return { library, wishlist };
}

/** Whether an Album is saved, as far as that is known, for its badges. */
export function savedStateOf({ library, wishlist }: SavedAlbums, id: string) {
    return {
        inLibrary: library.items.some((item) => item.id === id),
        onWishlist: wishlist.items.some((item) => item.id === id),
    };
}

/** Announces the loading of the saved Albums, without showing it. */
export function SavedAlbumsStatus({
    saved: { library, wishlist },
    announced = true,
}: {
    saved: SavedAlbums;
    /** Whether to say anything yet. */
    announced?: boolean;
}) {
    return (
        <p className='sr-only' aria-live='polite'>
            {!announced
                ? ''
                : library.pending || wishlist.pending
                  ? 'Checking saved album status...'
                  : library.error || wishlist.error
                    ? ''
                    : 'Saved album status checked.'}
        </p>
    );
}

/** Says which of the two lists could not be loaded, with one Retry for both. */
export function SavedAlbumsError({
    saved: { library, wishlist },
    onRetry,
}: {
    saved: SavedAlbums;
    onRetry: (event: MouseEvent<HTMLElement>) => void;
}) {
    if (!library.error && !wishlist.error) return null;
    return (
        <div role='alert'>
            {library.error && <p>{library.error}</p>}
            {wishlist.error && <p>{wishlist.error}</p>}
            <Button type='button' variant='filled' onClick={onRetry}>
                Retry saved albums
            </Button>
        </div>
    );
}
