'use client';

import { collectionListLabels } from '@/library/release-collection';
import Link from 'next/link';
import { Button } from '@/components/atoms/button';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import {
    formatLabels,
    type SavedAlbum,
    type WishedAlbum,
} from '@/library/schemas';
import { Skeleton } from '@/components/atoms/skeleton';
import { albumHref } from './detail-navigation';
import { AlbumArtwork } from './album-artwork';
import {
    FormatSelector,
    FormatSelectorPanel,
    formatFilterOptions,
} from './format-selector';
import { ArtistCredits } from './artist-credits';
import { isCardInteractiveTarget } from './card-navigation';
import { requestCollectionCountRefresh } from './collection-counts';
import { useListAnimation } from './list-animation';
import {
    readLibrary,
    readLibraryResponse,
    readWishlist,
} from './library-response';
import {
    countCollectionAlbums,
    filterAndSortCollectionEntries,
    serializeCollectionBrowseState,
    type CollectionBrowseState,
} from '@/library/collection-browsing';

const collectionCache = new Map<
    'library' | 'wishlist',
    Array<SavedAlbum | WishedAlbum>
>();

export function Library({
    wishlist = false,
    initialBrowse,
}: {
    wishlist?: boolean;
    initialBrowse: CollectionBrowseState;
}) {
    const router = useRouter();
    const collectionPath = wishlist ? '/wishlist' : '/';
    const browse = initialBrowse;
    const [albums, setAlbums] = useState<Array<
        SavedAlbum | WishedAlbum
    > | null>(
        () => collectionCache.get(wishlist ? 'wishlist' : 'library') ?? null,
    );
    const [error, setError] = useState('');
    const [attempt, setAttempt] = useState(0);
    const listRef = useListAnimation<HTMLUListElement>();

    useEffect(() => {
        const controller = new AbortController();
        const list = collectionListLabels[wishlist ? 'wishlist' : 'library'];
        async function load() {
            setError('');
            try {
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
                if (!controller.signal.aborted) {
                    collectionCache.set(
                        wishlist ? 'wishlist' : 'library',
                        result,
                    );
                    setAlbums(result);
                }
            } catch (caught) {
                if (!controller.signal.aborted) {
                    setError(
                        caught instanceof Error
                            ? caught.message
                            : `${list} could not be loaded.`,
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
                <Button
                    variant='outline'
                    className='mt-4'
                    type='button'
                    onClick={() => {
                        requestCollectionCountRefresh();
                        setAttempt((value) => value + 1);
                    }}
                >
                    Retry
                </Button>
            </div>
        );
    }
    if (!albums) return <CollectionGridSkeleton wishlist={wishlist} />;
    const updateBrowse = (next: CollectionBrowseState, replace = false) => {
        const href = `${collectionPath}${serializeCollectionBrowseState(next)}`;
        if (replace) router.replace(href, { scroll: false });
        else router.push(href, { scroll: false });
    };
    const hasUnknown =
        !wishlist &&
        albums.some(
            (album) => 'hasUnknownFormat' in album && album.hasUnknownFormat,
        );
    const formatOptions = formatFilterOptions(
        hasUnknown || browse.format === 'unknown',
    );
    const matchingEntries = filterAndSortCollectionEntries(
        albums,
        browse,
        wishlist ? 'wishlist' : 'library',
    );
    const totalAlbumCount = countCollectionAlbums(albums);
    const matchingAlbumCount = countCollectionAlbums(matchingEntries);

    const grouped = new Map<string, Array<SavedAlbum | WishedAlbum>>();
    for (const album of matchingEntries) {
        const entries = grouped.get(album.id);
        if (entries) entries.push(album);
        else grouped.set(album.id, [album]);
    }
    const sourcePath = `${collectionPath}${serializeCollectionBrowseState({
        ...browse,
    })}`;
    return (
        <>
            <FormatSelector
                options={formatOptions}
                value={browse.format}
                onValueChange={(format) => updateBrowse({ ...browse, format })}
                label='Format'
                look='pills'
            >
                {(formatSelector) => (
                    <>
                        <div className='collection-browse-controls'>
                            {formatSelector}
                            <div className='collection-browse-fields'>
                                <div>
                                    <label htmlFor='collection-search'>
                                        Search album, artist, or edition
                                    </label>
                                    <input
                                        id='collection-search'
                                        type='search'
                                        value={browse.query}
                                        onChange={(event) => {
                                            const query =
                                                event.currentTarget.value;
                                            updateBrowse(
                                                { ...browse, query },
                                                true,
                                            );
                                        }}
                                    />
                                </div>
                                <div>
                                    <label htmlFor='collection-sort'>
                                        Sort by
                                    </label>
                                    <select
                                        id='collection-sort'
                                        value={browse.sort}
                                        onChange={(event) =>
                                            updateBrowse({
                                                ...browse,
                                                sort:
                                                    event.currentTarget
                                                        .value === 'artist'
                                                        ? 'artist'
                                                        : event.currentTarget
                                                                .value ===
                                                            'dateAdded'
                                                          ? 'dateAdded'
                                                          : 'title',
                                            })
                                        }
                                    >
                                        <option value='title'>
                                            Album title
                                        </option>
                                        <option value='artist'>Artist</option>
                                        <option value='dateAdded'>
                                            Date added
                                        </option>
                                    </select>
                                </div>
                            </div>
                        </div>
                        <FormatSelectorPanel value={browse.format}>
                            <p
                                className='collection-result-count'
                                role='status'
                            >
                                Showing {matchingAlbumCount} of{' '}
                                {totalAlbumCount} albums
                            </p>
                            {totalAlbumCount === 0 ? (
                                <div className='empty-state'>
                                    <h2>
                                        Your {wishlist ? 'wishlist' : 'library'}{' '}
                                        is empty
                                    </h2>
                                    <p>
                                        {wishlist
                                            ? 'Keep track of editions you would like to own.'
                                            : 'Keep track of the editions you own.'}
                                    </p>
                                    <Button href='/search'>
                                        Search Artists and Albums
                                    </Button>
                                </div>
                            ) : matchingAlbumCount === 0 ? (
                                <div className='empty-state'>
                                    <h2>No albums match these filters</h2>
                                    <p>
                                        Try a different Format or search term.
                                    </p>
                                    <Button
                                        variant='outline'
                                        type='button'
                                        onClick={() => {
                                            updateBrowse({
                                                format: 'all',
                                                query: '',
                                                sort: browse.sort,
                                            });
                                        }}
                                    >
                                        Clear filters
                                    </Button>
                                </div>
                            ) : (
                                <ul
                                    ref={listRef}
                                    className='results collection-grid'
                                    aria-label={
                                        wishlist
                                            ? 'Wishlist albums'
                                            : 'Library albums'
                                    }
                                >
                                    {[...grouped.values()].map((entries) => {
                                        const album = entries[0]!;
                                        return (
                                            <li key={album.id}>
                                                <div
                                                    className='album-card collection-card clickable-card'
                                                    onClick={(event) => {
                                                        if (
                                                            isCardInteractiveTarget(
                                                                event.target,
                                                            )
                                                        )
                                                            return;
                                                        router.push(
                                                            albumHref(
                                                                album.id,
                                                                sourcePath,
                                                            ),
                                                        );
                                                    }}
                                                >
                                                    <AlbumArtwork
                                                        id={album.id}
                                                        transition
                                                    />
                                                    <div className='collection-card-details'>
                                                        <Link
                                                            className='card-primary-link'
                                                            href={albumHref(
                                                                album.id,
                                                                sourcePath,
                                                            )}
                                                            id={`album-${album.id}`}
                                                            aria-labelledby={`album-${album.id} editions-${album.id}`}
                                                        >
                                                            <strong>
                                                                {album.title}
                                                            </strong>
                                                            <span className='sr-only'>
                                                                {' '}
                                                                {album.artist}
                                                            </span>
                                                        </Link>
                                                        <span className='muted block'>
                                                            <ArtistCredits
                                                                credits={
                                                                    album.credits
                                                                }
                                                                fallback={
                                                                    album.artist
                                                                }
                                                                ownPath={
                                                                    sourcePath
                                                                }
                                                            />
                                                            {album.year
                                                                ? ` · `
                                                                : ''}
                                                            {album.year}
                                                        </span>
                                                        <div
                                                            className='collection-editions'
                                                            id={`editions-${album.id}`}
                                                        >
                                                            {entries.map(
                                                                (entry) => (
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
                                                                                {
                                                                                    ' · '
                                                                                }
                                                                                {entry
                                                                                    .formats
                                                                                    .length ===
                                                                                0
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
                                                                                          .join(
                                                                                              ', ',
                                                                                          )}
                                                                            </>
                                                                        )}
                                                                    </div>
                                                                ),
                                                            )}
                                                        </div>
                                                    </div>
                                                </div>
                                            </li>
                                        );
                                    })}
                                </ul>
                            )}
                        </FormatSelectorPanel>
                    </>
                )}
            </FormatSelector>
        </>
    );
}

/**
 * Skeleton cards in the collection grid's layout, shown while the Library or
 * Wishlist loads. The busy region announces the load to screen readers only.
 */
function CollectionGridSkeleton({ wishlist }: { wishlist: boolean }) {
    return (
        <div className='collection-grid-skeleton' aria-busy='true'>
            <p className='sr-only' role='status'>
                Loading {wishlist ? 'Wishlist' : 'Library'}...
            </p>
            <ul className='results collection-grid' aria-hidden='true'>
                {Array.from({ length: 12 }, (_, index) => (
                    <li key={index}>
                        <div className='album-card collection-card'>
                            <Skeleton className='collection-card-skeleton-art' />
                            <div className='collection-card-details'>
                                <Skeleton className='skeleton-line skeleton-title' />
                                <Skeleton className='skeleton-line skeleton-text' />
                                <div className='collection-editions'>
                                    <Skeleton className='skeleton-line skeleton-short' />
                                </div>
                            </div>
                        </div>
                    </li>
                ))}
            </ul>
        </div>
    );
}
