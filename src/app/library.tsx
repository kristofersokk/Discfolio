'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { formatLabels, type WishedAlbum } from '../library/schemas';
import { albumHref } from './album-navigation';
import { AlbumArtwork } from './album-artwork';
import { ArtistCredits } from './artist-credits';
import { isCardInteractiveTarget } from './card-navigation';
import { requestCollectionCountRefresh } from './collection-counts';
import { useListAnimation } from './list-animation';
import {
    readLibrary,
    readLibraryResponse,
    readWishlist,
} from './library-response';

export function Library({
    wishlist = false,
    returnTo,
}: {
    wishlist?: boolean;
    returnTo?: string;
}) {
    const router = useRouter();
    const sourcePath = returnTo ?? (wishlist ? '/wishlist' : '/');
    const [albums, setAlbums] = useState<WishedAlbum[] | null>(null);
    const [error, setError] = useState('');
    const [attempt, setAttempt] = useState(0);
    const listRef = useListAnimation<HTMLUListElement>();

    useEffect(() => {
        const controller = new AbortController();
        async function load() {
            setError('');
            try {
                const list = wishlist ? 'Wishlist' : 'Library';
                const response = await fetch(
                    wishlist ? '/api/wishlist' : '/api/library',
                    {
                        signal: controller.signal,
                    },
                );
                const data = await readLibraryResponse(response, list);
                const result = wishlist
                    ? readWishlist(data)
                    : readLibrary(data);
                if (!controller.signal.aborted) setAlbums(result);
            } catch (caught) {
                if (!controller.signal.aborted) {
                    setError(
                        caught instanceof Error
                            ? caught.message
                            : `${wishlist ? 'Wishlist' : 'Library'} could not be loaded.`,
                    );
                }
            }
        }
        void load();
        return () => controller.abort();
    }, [attempt, wishlist]);

    if (error) {
        return (
            <div className='search-status' role='alert'>
                <p>{error}</p>
                <button
                    className='button secondary-button mt-4'
                    type='button'
                    onClick={() => {
                        requestCollectionCountRefresh();
                        setAttempt((value) => value + 1);
                    }}
                >
                    Retry
                </button>
            </div>
        );
    }
    if (!albums)
        return (
            <p className='search-status' role='status'>
                Loading {wishlist ? 'Wishlist' : 'Library'}...
            </p>
        );
    if (albums.length === 0) {
        return (
            <div className='empty-state'>
                <h2>Your {wishlist ? 'wishlist' : 'library'} is empty</h2>
                <p>
                    {wishlist
                        ? 'Keep track of editions you would like to own.'
                        : 'Keep track of the editions you own.'}
                </p>
                <Link className='button' href='/search'>
                    Search albums
                </Link>
            </div>
        );
    }
    const grouped = new Map<string, WishedAlbum[]>();
    for (const album of albums) {
        const entries = grouped.get(album.id);
        if (entries) entries.push(album);
        else grouped.set(album.id, [album]);
    }
    return (
        <ul
            ref={listRef}
            className='results collection-grid'
            aria-label={wishlist ? 'Wishlist albums' : 'Library albums'}
        >
            {[...grouped.values()].map((entries) => {
                const album = entries[0]!;
                return (
                    <li key={album.id}>
                        <div
                            className='album-card collection-card clickable-card'
                            onClick={(event) => {
                                if (isCardInteractiveTarget(event.target))
                                    return;
                                router.push(albumHref(album.id, sourcePath));
                            }}
                        >
                            <AlbumArtwork
                                id={album.id}
                                transition
                                saved
                                edition={album.editionId ?? 'standard'}
                            />
                            <div className='collection-card-details'>
                                <Link
                                    className='card-primary-link'
                                    href={albumHref(album.id, sourcePath)}
                                    id={`album-${album.id}`}
                                    aria-labelledby={`album-${album.id} editions-${album.id}`}
                                >
                                    <strong>{album.title}</strong>
                                    <span className='sr-only'>
                                        {' '}
                                        {album.artist}
                                    </span>
                                </Link>
                                <span className='muted block'>
                                    <ArtistCredits
                                        credits={album.credits}
                                        fallback={album.artist}
                                    />
                                    {album.year ? ` · ${album.year}` : ''}
                                </span>
                                <div
                                    className='collection-editions'
                                    id={`editions-${album.id}`}
                                >
                                    {entries.map((entry) => (
                                        <div
                                            key={entry.editionId ?? 'standard'}
                                        >
                                            {entry.editionName || 'Standard'} ·{' '}
                                            {entry.formats.length === 0
                                                ? wishlist
                                                    ? 'Any format'
                                                    : 'Unknown format'
                                                : entry.formats
                                                      .map(
                                                          (format) =>
                                                              formatLabels[
                                                                  format
                                                              ],
                                                      )
                                                      .join(', ')}
                                        </div>
                                    ))}
                                </div>
                            </div>
                        </div>
                    </li>
                );
            })}
        </ul>
    );
}
