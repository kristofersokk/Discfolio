'use client';

import { collectionListLabels } from '@/library/release-collection';
import Link from 'next/link';
import { Button } from '@/components/atoms/button';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import {
    formatLabels,
    type SavedAlbum,
    type WishedAlbum,
    standardEditionName,
} from '@/library/schemas';
import {
    BrowseFieldSkeleton,
    FilterField,
    SortField,
} from '@/components/molecules/browse-field';
import { Skeleton } from '@/components/atoms/skeleton';
import { Tooltip } from '@/components/atoms/tooltip';
import { albumHref } from './detail-navigation';
import { AlbumArtwork } from './album-artwork';
import {
    FormatPillsSkeleton,
    FormatSelector,
    FormatSelectorPanel,
    formatFilterOptions,
} from '@/components/molecules/format-selector';
import { ArtistCredits } from '@/components/molecules/artist-credits';
import { cn } from '@/lib/utils';
import { anyEditionLabel } from '@/library/wishes';
import { isCardInteractiveTarget } from './card-navigation';
import { requestCollectionCountRefresh } from './collection-counts';
import { useListAnimation } from './list-animation';
import { readableMessage } from './readable-error';
import { focusAfterRetry, retryAreaProps } from './retry-focus';
import { rememberUnknownFormat } from './unknown-format-cookie';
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

const collectionSortOptions = [
    { value: 'title', label: 'Album title' },
    { value: 'artist', label: 'Artist' },
    { value: 'dateAdded', label: 'Date added' },
] as const;

const collectionCache = new Map<
    'library' | 'wishlist',
    Array<SavedAlbum | WishedAlbum>
>();

export function Library({
    wishlist = false,
    initialBrowse,
    expectUnknownFormat = false,
}: {
    wishlist?: boolean;
    initialBrowse: CollectionBrowseState;
    /** Leaves room for the Unknown pill while the Library loads. */
    expectUnknownFormat?: boolean;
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
    const area = useRef<HTMLDivElement>(null);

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
                    if (!wishlist)
                        rememberUnknownFormat(hasUnknownFormat(result));
                    setAlbums(result);
                }
            } catch (caught) {
                if (!controller.signal.aborted) {
                    setError(
                        readableMessage(
                            caught,
                            `${list} could not be loaded. Please retry.`,
                        ),
                    );
                }
            }
        }
        void load();
        return () => controller.abort();
    }, [attempt, wishlist]);

    // Every state below returns this same element with other content, so that it
    // can keep the focus of a pressed Retry.
    const areaProps = {
        ref: area,
        ...retryAreaProps(
            collectionListLabels[wishlist ? 'wishlist' : 'library'],
            Boolean(error) || attempt > 0,
        ),
    };
    if (error) {
        return (
            <div {...areaProps}>
                <div className='search-status' role='alert'>
                    <p>{error}</p>
                    <Button
                        variant='outline'
                        className='mt-4'
                        type='button'
                        onClick={(event) => {
                            focusAfterRetry(event.currentTarget, area.current);
                            requestCollectionCountRefresh();
                            setAttempt((value) => value + 1);
                        }}
                    >
                        Retry
                    </Button>
                </div>
            </div>
        );
    }
    if (!albums)
        return (
            <div {...areaProps}>
                <CollectionGridSkeleton
                    wishlist={wishlist}
                    format={browse.format}
                    expectUnknownFormat={expectUnknownFormat}
                />
            </div>
        );
    const updateBrowse = (next: CollectionBrowseState, replace = false) => {
        const href = `${collectionPath}${serializeCollectionBrowseState(next)}`;
        if (replace) router.replace(href, { scroll: false });
        else router.push(href, { scroll: false });
    };
    const formatOptions = formatFilterOptions(
        hasUnknownFormat(albums) || browse.format === 'unknown',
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
        <div {...areaProps}>
            <FormatSelector
                options={formatOptions}
                value={browse.format}
                onValueChange={(format) => updateBrowse({ ...browse, format })}
                label='Format'
                look='pills'
            >
                {(formatSelector) => (
                    <>
                        <div className='collection-browse'>
                            <div
                                className='collection-browse-controls'
                                data-slot='collection-controls'
                            >
                                {formatSelector}
                                <div className='collection-browse-fields'>
                                    <FilterField
                                        label={
                                            wishlist
                                                ? 'Filter Wishlist'
                                                : 'Filter Library'
                                        }
                                        placeholder='Album, artist, or edition'
                                        value={browse.query}
                                        onValueChange={(query) =>
                                            updateBrowse(
                                                { ...browse, query },
                                                true,
                                            )
                                        }
                                    />
                                    <SortField
                                        options={collectionSortOptions}
                                        value={browse.sort}
                                        onValueChange={(sort) =>
                                            updateBrowse({ ...browse, sort })
                                        }
                                    />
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
                                        variant='filled'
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
                                                        title={album.title}
                                                        transition
                                                    />
                                                    <div className='collection-card-details'>
                                                        <CardTitle
                                                            album={album}
                                                            sourcePath={
                                                                sourcePath
                                                            }
                                                        />
                                                        <span
                                                            className='muted block'
                                                            data-slot='card-artist'
                                                        >
                                                            <ArtistCredits
                                                                credits={
                                                                    album.credits
                                                                }
                                                                fallback={
                                                                    album.artist
                                                                }
                                                                year={
                                                                    album.year
                                                                }
                                                                ownPath={
                                                                    sourcePath
                                                                }
                                                            />
                                                        </span>
                                                        <div
                                                            className={cn(
                                                                'collection-editions',
                                                                wishlist &&
                                                                    'collection-wishes',
                                                            )}
                                                            data-slot='card-editions'
                                                            id={`editions-${album.id}`}
                                                        >
                                                            {entries.map(
                                                                (entry) => (
                                                                    <EntryLine
                                                                        key={
                                                                            isAlbumWish(
                                                                                entry,
                                                                            )
                                                                                ? 'any'
                                                                                : (entry.editionId ??
                                                                                  'standard')
                                                                        }
                                                                        entry={
                                                                            entry
                                                                        }
                                                                    />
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
        </div>
    );
}

/** Whether an Album has an unknown Format; only Library entries can. */
function hasUnknownFormat(albums: Array<SavedAlbum | WishedAlbum>): boolean {
    return albums.some(
        (album) => 'hasUnknownFormat' in album && album.hasUnknownFormat,
    );
}

/** Whether the entry is a wish for the Album in any Edition. */
function isAlbumWish(entry: SavedAlbum | WishedAlbum): boolean {
    return 'anyEdition' in entry && entry.anyEdition === true;
}

/** An Edition of a card with its Formats, or the Album wish with its own. */
function EntryLine({ entry }: { entry: SavedAlbum | WishedAlbum }) {
    if (isAlbumWish(entry))
        return (
            <div>
                <span className='inline-block rounded-full bg-wishlist px-2 text-wishlist-foreground'>
                    {anyEditionLabel}
                </span>
                <span className='mt-1.5 block'>{formatNames(entry)}</span>
            </div>
        );
    return (
        <div>
            {entry.editionName || standardEditionName}{' '}
            {/* Moves to the next line as a whole, so that no line ends in the dot. */}
            <span className='inline-block'>· {formatNames(entry)}</span>
        </div>
    );
}

/** The Formats of a card's Edition, for the end of its Edition line. */
function formatNames(entry: SavedAlbum | WishedAlbum): string {
    const names = entry.formats.map((format) => formatLabels[format]);
    // Only Library entries have the field: a wish has chosen Formats or any.
    if (!('hasUnknownFormat' in entry)) return names.join(', ') || 'Any format';
    if (entry.hasUnknownFormat || names.length === 0)
        names.push('Unknown format');
    return names.join(', ');
}

/** The Album link of a card. A title cut to two lines has a tooltip. */
function CardTitle({
    album,
    sourcePath,
}: {
    album: SavedAlbum | WishedAlbum;
    sourcePath: string;
}) {
    const title = useRef<HTMLElement>(null);
    return (
        <Tooltip
            content={album.title}
            wraps
            opensWhen={() =>
                title.current !== null &&
                title.current.scrollHeight > title.current.clientHeight
            }
        >
            <Link
                className='card-primary-link'
                href={albumHref(album.id, sourcePath)}
                id={`album-${album.id}`}
                aria-labelledby={`album-${album.id} editions-${album.id}`}
            >
                <strong ref={title} className='line-clamp-2'>
                    {album.title}
                </strong>
                <span className='sr-only'> {album.artist}</span>
            </Link>
        </Tooltip>
    );
}

/**
 * A Skeleton of the controls, the result count and the cards, shown while the
 * Library or Wishlist loads, so that nothing moves when the list arrives. The
 * busy region announces the load to screen readers only.
 */
function CollectionGridSkeleton({
    wishlist,
    format,
    expectUnknownFormat,
}: {
    wishlist: boolean;
    format: CollectionBrowseState['format'];
    expectUnknownFormat: boolean;
}) {
    return (
        <div className='collection-grid-skeleton' aria-busy='true'>
            <p className='sr-only' role='status'>
                Loading {wishlist ? 'Wishlist' : 'Library'}...
            </p>
            <div className='collection-browse'>
                <div className='collection-browse-controls'>
                    <FormatPillsSkeleton
                        options={formatFilterOptions(
                            expectUnknownFormat || format === 'unknown',
                        )}
                        value={format}
                    />
                    <div className='collection-browse-fields'>
                        <BrowseFieldSkeleton />
                        <BrowseFieldSkeleton />
                    </div>
                </div>
            </div>
            <p className='collection-result-count' aria-hidden='true'>
                <span className='flex h-[1lh] items-center'>
                    <Skeleton className='h-[0.9em] w-52' />
                </span>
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
