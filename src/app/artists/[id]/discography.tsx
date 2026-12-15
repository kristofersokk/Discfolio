'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { z } from 'zod';
import type { AlbumDetail, Artist } from '../../../catalog/musicbrainz';
import { albumIdSchema } from '../../../catalog/schemas';
import {
    albumMetadataSchema,
    type SavedAlbum,
    type WishedAlbum,
} from '../../../library/schemas';
import { AlbumArtwork } from '../../album-artwork';
import { ArtistCredits } from '../../artist-credits';
import { readCatalogResponse } from '../../catalog-response';
import {
    readLibrary,
    readLibraryResponse,
    readWishlist,
} from '../../library-response';

const artistSchema = z.object({
    id: albumIdSchema,
    name: z.string(),
    disambiguation: z.string().nullable(),
    type: z.string().nullable(),
    country: z.string().nullable(),
});
const pageSchema = z.object({
    albums: z.array(albumMetadataSchema),
    ineligibleIds: z.array(albumIdSchema),
    nextOffset: z.number().int().nonnegative().nullable(),
    total: z.number().int().nonnegative(),
});
type Discography = {
    artist: Artist | null;
    albums: AlbumDetail[];
    ineligibleIds: string[];
    offset: number;
    total: number | null;
    complete: boolean;
    scroll: number;
};
type SavedState<T> = { items: T[]; pending: boolean; error: string };
const cache = new Map<string, Discography>();
const savedCache = new Map<
    string,
    { library: SavedAlbum[]; wishlist: WishedAlbum[] }
>();

function initial(id: string): Discography {
    return (
        cache.get(id) ?? {
            artist: null,
            albums: [],
            ineligibleIds: [],
            offset: 0,
            total: null,
            complete: false,
            scroll: 0,
        }
    );
}

export function ArtistDiscography({ id }: { id: string }) {
    const [data, setData] = useState<Discography>(() => initial(id));
    const [error, setError] = useState('');
    const [attempt, setAttempt] = useState(0);
    const [library, setLibrary] = useState<SavedState<SavedAlbum>>(() => ({
        items: savedCache.get(id)?.library ?? [],
        pending: true,
        error: '',
    }));
    const [wishlist, setWishlist] = useState<SavedState<WishedAlbum>>(() => ({
        items: savedCache.get(id)?.wishlist ?? [],
        pending: true,
        error: '',
    }));
    const scrollToRestore = useRef<number | null>(data.scroll || null);

    useEffect(() => {
        const cancel = () => {
            scrollToRestore.current = null;
        };
        const frame = requestAnimationFrame(() => {
            if (scrollToRestore.current !== null)
                window.scrollTo(0, scrollToRestore.current);
        });
        window.addEventListener('wheel', cancel, { passive: true });
        window.addEventListener('touchstart', cancel, { passive: true });
        window.addEventListener('pointerdown', cancel, { passive: true });
        window.addEventListener('keydown', cancel);
        return () => {
            cancelAnimationFrame(frame);
            window.removeEventListener('wheel', cancel);
            window.removeEventListener('touchstart', cancel);
            window.removeEventListener('pointerdown', cancel);
            window.removeEventListener('keydown', cancel);
        };
    }, []);

    useEffect(() => {
        if (
            library.pending ||
            wishlist.pending ||
            scrollToRestore.current === null
        )
            return;
        const frame = requestAnimationFrame(() => {
            if (scrollToRestore.current === null) return;
            window.scrollTo(0, scrollToRestore.current);
            scrollToRestore.current = null;
        });
        return () => cancelAnimationFrame(frame);
    }, [library.pending, wishlist.pending]);

    useEffect(() => {
        const controller = new AbortController();
        async function loadSaved<T extends SavedAlbum | WishedAlbum>(
            list: 'library' | 'wishlist',
            read: (value: unknown) => T[],
            set: (value: SavedState<T>) => void,
            previous: T[],
        ) {
            set({ items: previous, pending: true, error: '' });
            try {
                const response = await fetch(`/api/${list}`, {
                    signal: controller.signal,
                });
                const values = read(
                    await readLibraryResponse(
                        response,
                        list === 'library' ? 'Library' : 'Wishlist',
                    ),
                );
                if (!controller.signal.aborted) {
                    savedCache.set(id, {
                        library: savedCache.get(id)?.library ?? [],
                        wishlist: savedCache.get(id)?.wishlist ?? [],
                        [list]: values.filter((album) =>
                            album.credits.some((credit) => credit.id === id),
                        ),
                    });
                    set({ items: values, pending: false, error: '' });
                }
            } catch (caught) {
                if (!controller.signal.aborted) {
                    savedCache.delete(id);
                    set({
                        items: [],
                        pending: false,
                        error:
                            caught instanceof Error
                                ? caught.message
                                : 'Saved albums could not be loaded. Please retry.',
                    });
                }
            }
        }
        void loadSaved(
            'library',
            readLibrary,
            setLibrary,
            savedCache.get(id)?.library ?? [],
        );
        void loadSaved(
            'wishlist',
            readWishlist,
            setWishlist,
            savedCache.get(id)?.wishlist ?? [],
        );
        return () => controller.abort();
    }, [id, attempt]);

    useEffect(() => {
        const controller = new AbortController();
        let current = initial(id);
        async function load() {
            setError('');
            try {
                if (!current.artist) {
                    const response = await fetch(`/api/artists/${id}`, {
                        signal: controller.signal,
                    });
                    const parsed = artistSchema.safeParse(
                        await readCatalogResponse(response),
                    );
                    if (!parsed.success)
                        throw new Error(
                            'The catalog returned an invalid artist. Please retry.',
                        );
                    if (controller.signal.aborted) return;
                    current = { ...current, artist: parsed.data };
                    cache.set(id, current);
                    setData(current);
                }
                while (!current.complete) {
                    const response = await fetch(
                        `/api/artists/${id}/albums?offset=${current.offset}`,
                        { signal: controller.signal },
                    );
                    const parsed = pageSchema.safeParse(
                        await readCatalogResponse(response),
                    );
                    if (
                        !parsed.success ||
                        (parsed.data.nextOffset !== null &&
                            parsed.data.nextOffset <= current.offset)
                    )
                        throw new Error(
                            'The catalog returned an invalid discography page. Please retry.',
                        );
                    const page = parsed.data;
                    if (controller.signal.aborted) return;
                    const ids = new Set(
                        current.albums.map((album) => album.id),
                    );
                    current = {
                        ...current,
                        albums: [
                            ...current.albums,
                            ...page.albums.filter(
                                (album) => !ids.has(album.id),
                            ),
                        ],
                        ineligibleIds: [
                            ...current.ineligibleIds,
                            ...page.ineligibleIds,
                        ],
                        offset: page.nextOffset ?? page.total,
                        total: page.total,
                        complete: page.nextOffset === null,
                    };
                    cache.set(id, current);
                    setData(current);
                }
            } catch (caught) {
                if (!controller.signal.aborted)
                    setError(
                        caught instanceof Error
                            ? caught.message
                            : 'Discography could not be loaded. Please retry.',
                    );
            }
        }
        void load();
        return () => controller.abort();
    }, [id, attempt]);

    const savedEntries = [...library.items, ...wishlist.items];
    const savedAlbums = savedEntries.filter((album) =>
        album.credits.some((credit) => credit.id === id),
    );
    const savedArtistName = savedAlbums
        .flatMap((album) => album.credits)
        .find((credit) => credit.id === id)?.name;
    const catalogIds = new Set(data.albums.map((album) => album.id));
    const ineligibleIds = new Set(data.ineligibleIds);
    const merged = new Map(data.albums.map((album) => [album.id, album]));
    for (const album of savedAlbums)
        if (!merged.has(album.id) && !ineligibleIds.has(album.id))
            merged.set(album.id, album);
    const albums = [...merged.values()].sort((a, b) => {
        if (a.year === null && b.year !== null) return 1;
        if (a.year !== null && b.year === null) return -1;
        return (
            (a.year ?? '').localeCompare(b.year ?? '') ||
            a.title.localeCompare(b.title)
        );
    });

    return (
        <section>
            <Link className='back-link' href='/search'>
                Back to search
            </Link>
            {data.artist && (
                <>
                    <h1>{data.artist.name}</h1>
                    <p className='muted'>
                        {[
                            data.artist.disambiguation,
                            data.artist.type,
                            data.artist.country,
                        ]
                            .filter(Boolean)
                            .join(' · ')}
                    </p>
                </>
            )}
            {!data.artist && savedArtistName && <h1>{savedArtistName}</h1>}
            <h2>Discography</h2>
            <p className='search-status' role='status' aria-live='polite'>
                {data.complete
                    ? albums.length
                        ? 'Discography complete.'
                        : library.pending || wishlist.pending
                          ? 'Discography complete. Checking saved albums...'
                          : library.error || wishlist.error
                            ? 'No catalog albums found. Saved albums could not be verified.'
                            : 'No albums found.'
                    : `Discography incomplete. ${data.total === null ? 'Loading catalog...' : `Loaded ${data.offset} of ${data.total} catalog entries.`}`}
            </p>
            {error && (
                <div role='alert'>
                    <p>{error}</p>
                    <button
                        type='button'
                        className='button secondary-button'
                        onClick={() => setAttempt((value) => value + 1)}
                    >
                        Retry
                    </button>
                </div>
            )}
            {(library.pending || wishlist.pending) && (
                <p aria-live='polite'>Checking saved album status...</p>
            )}
            {(library.error || wishlist.error) && (
                <div role='alert'>
                    {library.error && <p>{library.error}</p>}
                    {wishlist.error && <p>{wishlist.error}</p>}
                    <button
                        type='button'
                        className='button secondary-button'
                        onClick={() => setAttempt((value) => value + 1)}
                    >
                        Retry saved albums
                    </button>
                </div>
            )}
            {albums.length > 0 && (
                <ul className='results' aria-label='Discography'>
                    {albums.map((album) => (
                        <li key={album.id}>
                            <div className='album-card'>
                                <AlbumArtwork
                                    id={album.id}
                                    saved={savedEntries.some(
                                        (item) => item.id === album.id,
                                    )}
                                    edition={
                                        savedEntries.find(
                                            (item) => item.id === album.id,
                                        )?.editionId ?? 'standard'
                                    }
                                />
                                <span>
                                    <Link
                                        href={`/albums/${album.id}?fromArtist=${id}`}
                                        onClick={() =>
                                            cache.set(id, {
                                                ...data,
                                                scroll: window.scrollY,
                                            })
                                        }
                                    >
                                        <strong>{album.title}</strong>
                                    </Link>
                                    <span className='muted block'>
                                        <ArtistCredits
                                            credits={album.credits}
                                            fallback={album.artist}
                                        />
                                        {album.year ? ` · ${album.year}` : ''}
                                    </span>
                                    {!library.pending &&
                                        library.items.some(
                                            (item) => item.id === album.id,
                                        ) && (
                                            <span className='block'>
                                                In Library
                                            </span>
                                        )}
                                    {!wishlist.pending &&
                                        wishlist.items.some(
                                            (item) => item.id === album.id,
                                        ) && (
                                            <span className='block'>
                                                On Wishlist
                                            </span>
                                        )}
                                    {data.complete &&
                                        !catalogIds.has(album.id) &&
                                        ((!library.pending &&
                                            library.items.some(
                                                (item) => item.id === album.id,
                                            )) ||
                                            (!wishlist.pending &&
                                                wishlist.items.some(
                                                    (item) =>
                                                        item.id === album.id,
                                                ))) && (
                                            <span className='block'>
                                                Saved-only
                                            </span>
                                        )}
                                </span>
                            </div>
                        </li>
                    ))}
                </ul>
            )}
        </section>
    );
}
