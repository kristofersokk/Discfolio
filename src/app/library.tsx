'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import {
    formatLabels,
    ownedFormats,
    type SavedAlbum,
    type WishedAlbum,
} from '@/library/schemas';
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
import {
    countCollectionAlbums,
    filterAndSortCollectionEntries,
    serializeCollectionBrowseState,
    type CollectionBrowseState,
} from '@/library/collection-browsing';
import {
    PrototypeControls,
    PrototypeFormatSelector,
    readPrototypeLook,
} from './format-selector-prototype';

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
    const protoLook = readPrototypeLook(useSearchParams().get('proto'));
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
    const updateBrowse = (next: CollectionBrowseState, replace = false) => {
        const serialized = serializeCollectionBrowseState(next);
        const protoParam = protoLook
            ? `${serialized ? '&' : '?'}proto=${protoLook}`
            : '';
        const href = `${collectionPath}${serialized}${protoParam}`;
        if (replace) router.replace(href, { scroll: false });
        else router.push(href, { scroll: false });
    };
    const hasUnknown =
        !wishlist &&
        albums.some(
            (album) => 'hasUnknownFormat' in album && album.hasUnknownFormat,
        );
    const formats = [
        ...ownedFormats,
        ...(hasUnknown || browse.format === 'unknown'
            ? (['unknown'] as const)
            : []),
    ];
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
            {protoLook ? (
                <PrototypeControls
                    look={protoLook}
                    selector={
                        <PrototypeFormatSelector
                            look={protoLook}
                            label={`${wishlist ? 'Wishlist' : 'Library'} formats`}
                            value={browse.format}
                            onValueChange={(format) =>
                                updateBrowse({ ...browse, format })
                            }
                            options={[
                                { value: 'all' as const, label: 'All' },
                                ...formats.map((format) => ({
                                    value: format,
                                    label:
                                        format === 'unknown'
                                            ? 'Unknown'
                                            : formatLabels[format],
                                })),
                            ]}
                        />
                    }
                    fields={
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
                                        const query = event.currentTarget.value;
                                        updateBrowse(
                                            { ...browse, query },
                                            true,
                                        );
                                    }}
                                />
                            </div>
                            <div>
                                <label htmlFor='collection-sort'>Sort by</label>
                                <select
                                    id='collection-sort'
                                    value={browse.sort}
                                    onChange={(event) =>
                                        updateBrowse({
                                            ...browse,
                                            sort:
                                                event.currentTarget.value ===
                                                'artist'
                                                    ? 'artist'
                                                    : event.currentTarget
                                                            .value ===
                                                        'dateAdded'
                                                      ? 'dateAdded'
                                                      : 'title',
                                        })
                                    }
                                >
                                    <option value='title'>Album title</option>
                                    <option value='artist'>Artist</option>
                                    <option value='dateAdded'>
                                        Date added
                                    </option>
                                </select>
                            </div>
                        </div>
                    }
                />
            ) : (
                <div className='collection-browse-controls' data-proto-filter>
                    <fieldset className='library-format-filter'>
                        <legend>Format</legend>
                        <div className='format-segments'>
                            <label className='format-segment'>
                                <input
                                    type='radio'
                                    name='collection-format'
                                    value='all'
                                    checked={browse.format === 'all'}
                                    onChange={() =>
                                        updateBrowse({
                                            ...browse,
                                            format: 'all',
                                        })
                                    }
                                />
                                <span>All</span>
                            </label>
                            {formats.map((format) => (
                                <label className='format-segment' key={format}>
                                    <input
                                        type='radio'
                                        name='collection-format'
                                        value={format}
                                        checked={browse.format === format}
                                        onChange={() =>
                                            updateBrowse({
                                                ...browse,
                                                format,
                                            })
                                        }
                                    />
                                    <span>
                                        {format === 'unknown'
                                            ? 'Unknown'
                                            : formatLabels[format]}
                                    </span>
                                </label>
                            ))}
                        </div>
                    </fieldset>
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
                                    const query = event.currentTarget.value;
                                    updateBrowse({ ...browse, query }, true);
                                }}
                            />
                        </div>
                        <div>
                            <label htmlFor='collection-sort'>Sort by</label>
                            <select
                                id='collection-sort'
                                value={browse.sort}
                                onChange={(event) =>
                                    updateBrowse({
                                        ...browse,
                                        sort:
                                            event.currentTarget.value ===
                                            'artist'
                                                ? 'artist'
                                                : event.currentTarget.value ===
                                                    'dateAdded'
                                                  ? 'dateAdded'
                                                  : 'title',
                                    })
                                }
                            >
                                <option value='title'>Album title</option>
                                <option value='artist'>Artist</option>
                                <option value='dateAdded'>Date added</option>
                            </select>
                        </div>
                    </div>
                </div>
            )}
            <p className='collection-result-count' role='status'>
                Showing {matchingAlbumCount} of {totalAlbumCount} albums
            </p>
            {totalAlbumCount === 0 ? (
                <div className='empty-state'>
                    <h2>Your {wishlist ? 'wishlist' : 'library'} is empty</h2>
                    <p>
                        {wishlist
                            ? 'Keep track of editions you would like to own.'
                            : 'Keep track of the editions you own.'}
                    </p>
                    <Link className='button' href='/search'>
                        Search Artists and Albums
                    </Link>
                </div>
            ) : matchingAlbumCount === 0 ? (
                <div className='empty-state'>
                    <h2>No albums match these filters</h2>
                    <p>Try a different Format or search term.</p>
                    <button
                        className='button secondary-button'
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
                    </button>
                </div>
            ) : (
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
                                        if (
                                            isCardInteractiveTarget(
                                                event.target,
                                            )
                                        )
                                            return;
                                        router.push(
                                            albumHref(album.id, sourcePath),
                                        );
                                    }}
                                >
                                    <AlbumArtwork id={album.id} transition />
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
                                            {album.year ? ` · ` : ''}
                                            {album.year}
                                        </span>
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
                                                                      .join(
                                                                          ', ',
                                                                      )}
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
            )}
        </>
    );
}
