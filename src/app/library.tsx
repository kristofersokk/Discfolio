'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import {
    formatLabels,
    type SavedAlbum,
    type WishedAlbum,
} from '../library/schemas';
import { albumHref } from './album-navigation';
import { AlbumArtwork } from './album-artwork';
import { ArtistCredits } from './artist-credits';
import { isCardInteractiveTarget } from './card-navigation';
import { requestCollectionCountRefresh } from './collection-counts';
import { useListAnimation } from './list-animation';
import { MetadataAttribution } from './metadata-attribution';
import {
    readLibrary,
    readLibraryResponse,
    readWishlist,
} from './library-response';
import {
    filterLibraryByFormat,
    getAvailableLibraryFormats,
    parseLibraryFormatFilter,
    type LibraryFormatFilter,
} from '../library/library-format-filter';

export function Library({
    wishlist = false,
    returnTo,
    formatFilter = 'all',
}: {
    wishlist?: boolean;
    returnTo?: string;
    formatFilter?: LibraryFormatFilter;
}) {
    const router = useRouter();
    const sourcePath = returnTo ?? (wishlist ? '/wishlist' : '/');
    const [albums, setAlbums] = useState<Array<
        SavedAlbum | WishedAlbum
    > | null>(null);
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
    const availableFormats = wishlist ? [] : getAvailableLibraryFormats(albums);
    const formatOptions =
        formatFilter !== 'all' && !availableFormats.includes(formatFilter)
            ? [...availableFormats, formatFilter]
            : availableFormats;
    const formatFilterControl = !wishlist ? (
        <div className='library-format-filter'>
            <label htmlFor='library-format-filter'>Format</label>
            <select
                id='library-format-filter'
                value={formatFilter}
                onChange={(event) => {
                    const selected = parseLibraryFormatFilter(
                        event.currentTarget.value,
                    );
                    router.push(
                        selected === 'all'
                            ? '/'
                            : `/?format=${encodeURIComponent(selected)}`,
                        { scroll: false },
                    );
                }}
            >
                <option value='all'>All formats</option>
                {formatOptions.map((format) => (
                    <option key={format} value={format}>
                        {format === 'unknown'
                            ? 'Unknown'
                            : formatLabels[format]}
                    </option>
                ))}
            </select>
        </div>
    ) : null;
    const clearFormatFilter = () => router.push('/', { scroll: false });
    const filteredAlbums = wishlist
        ? albums
        : filterLibraryByFormat(albums, formatFilter);
    if (albums.length === 0 && (wishlist || formatFilter === 'all')) {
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
    if (filteredAlbums.length === 0) {
        return (
            <>
                {formatFilterControl}
                <div className='empty-state'>
                    <h2>No albums match this format</h2>
                    <p>
                        No owned Copies in your Library match the selected
                        format.
                    </p>
                    <button
                        className='button secondary-button'
                        type='button'
                        onClick={clearFormatFilter}
                    >
                        Show all formats
                    </button>
                </div>
            </>
        );
    }
    const grouped = new Map<string, Array<SavedAlbum | WishedAlbum>>();
    for (const album of filteredAlbums) {
        const entries = grouped.get(album.id);
        if (entries) entries.push(album);
        else grouped.set(album.id, [album]);
    }
    return (
        <>
            {formatFilterControl}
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
                                    router.push(
                                        albumHref(album.id, sourcePath),
                                    );
                                }}
                            >
                                <AlbumArtwork
                                    id={album.id}
                                    transition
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
                                    <MetadataAttribution
                                        sources={album.metadataSources}
                                        fields={
                                            album.credits?.length
                                                ? ['title', 'credits', 'year']
                                                : ['title', 'artist', 'year']
                                        }
                                    />
                                    <div
                                        className='collection-editions'
                                        id={`editions-${album.id}`}
                                    >
                                        {entries.map((entry) => (
                                            <div
                                                key={
                                                    entry.editionId ??
                                                    'standard'
                                                }
                                            >
                                                {entry.editionName ||
                                                    'Standard'}
                                                {wishlist && (
                                                    <>
                                                        {' · '}
                                                        {entry.formats
                                                            .length === 0
                                                            ? 'Any format'
                                                            : entry.formats
                                                                  .map(
                                                                      (
                                                                          format,
                                                                      ) =>
                                                                          formatLabels[
                                                                              format
                                                                          ],
                                                                  )
                                                                  .join(', ')}
                                                    </>
                                                )}
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            </div>
                        </li>
                    );
                })}
            </ul>
        </>
    );
}
