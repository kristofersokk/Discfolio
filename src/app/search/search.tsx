'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import type { Album, Artist } from '@/catalog/musicbrainz';
import { albumSearchSchema, artistSearchSchema } from '@/catalog/schemas';
import { Button } from '@/components/atoms/button';
import { albumHref } from '@/app/album-navigation';
import { AlbumArtwork } from '@/app/album-artwork';
import {
    BrowseCardSkeletons,
    LoadingStatusText,
} from '@/app/browse-card-skeleton';
import { ArtistCredits } from '@/app/artist-credits';
import { isCardInteractiveTarget } from '@/app/card-navigation';
import { useListAnimation } from '@/app/list-animation';
import {
    readAlbumPage,
    readArtistPage,
    readCatalogResponse,
} from '@/app/catalog-response';

type SearchStatus = 'idle' | 'loading' | 'success' | 'error';

type SearchResults<T> = {
    items: T[];
    nextOffset: number | null;
    status: SearchStatus;
    error: string;
    failedOffset: number;
    cacheState?: 'live' | 'fresh' | 'stale';
    cachedAt?: string;
    /** The page request running while `status` is `loading`. */
    request?: { offset: number; refresh: boolean };
};

type SearchPage<T> = {
    items: T[];
    nextOffset: number | null;
    cacheState?: 'live' | 'fresh' | 'stale';
    cachedAt?: string;
};

type SearchPageRequest<T> = (
    query: string,
    offset: number,
    signal: AbortSignal,
    refresh?: boolean,
) => Promise<SearchPage<T>>;

function emptyResults<T>(): SearchResults<T> {
    return {
        items: [],
        nextOffset: null,
        status: 'idle',
        error: '',
        failedOffset: 0,
    };
}

function useCatalogSearch<T extends { id: string }>(
    query: string,
    requestPage: SearchPageRequest<T>,
) {
    const [results, setResults] = useState<SearchResults<T>>(() =>
        emptyResults<T>(),
    );
    const sequence = useRef(0);
    const controller = useRef<AbortController | null>(null);

    const search = useCallback(
        async function searchPage(offset: number, refresh = false) {
            const requestId = ++sequence.current;
            controller.current?.abort();
            const currentController = new AbortController();
            controller.current = currentController;
            setResults((previous) => ({
                ...previous,
                error: '',
                status: 'loading',
                request: { offset, refresh },
            }));
            try {
                const page = await requestPage(
                    query,
                    offset,
                    currentController.signal,
                    refresh,
                );
                if (requestId !== sequence.current) return;
                setResults((previous) => ({
                    ...mergeSearchPage(
                        previous,
                        page.items,
                        page.nextOffset,
                        offset,
                    ),
                    ...((page.cacheState ?? previous.cacheState)
                        ? { cacheState: page.cacheState ?? previous.cacheState }
                        : {}),
                    ...((page.cachedAt ?? previous.cachedAt)
                        ? { cachedAt: page.cachedAt ?? previous.cachedAt }
                        : {}),
                }));
                if (!refresh && page.cacheState === 'stale')
                    void searchPage(offset, true);
            } catch (error) {
                if (
                    requestId !== sequence.current ||
                    currentController.signal.aborted
                )
                    return;
                setResults((previous) => ({
                    ...previous,
                    failedOffset: offset,
                    error:
                        error instanceof Error
                            ? error.message
                            : 'The catalog request failed. Please retry.',
                    status: 'error',
                }));
            }
        },
        [query, requestPage],
    );

    const reset = useCallback(() => {
        sequence.current += 1;
        controller.current?.abort();
        setResults(emptyResults());
    }, []);

    useEffect(
        () => () => {
            sequence.current += 1;
            controller.current?.abort();
        },
        [],
    );

    return { results, search, reset };
}

/** Whether a search, a refresh or a load-more of these results is running. */
function isRunning<T>(
    results: SearchResults<T>,
    action: 'search' | 'refresh' | 'more',
) {
    if (results.status !== 'loading' || !results.request) return false;
    const { offset, refresh } = results.request;
    if (action === 'refresh') return refresh;
    return !refresh && (action === 'more' ? offset > 0 : offset === 0);
}

/** How many skeleton cards stand in for the next page of results. */
const skeletonCardCount = 3;

function validationError(message: string | undefined) {
    return new Error(message ?? 'Invalid search input.');
}

async function requestArtistPage(
    query: string,
    offset: number,
    signal: AbortSignal,
    refresh = false,
): Promise<SearchPage<Artist>> {
    const parsed = artistSearchSchema.safeParse({ query, offset });
    if (!parsed.success) throw validationError(parsed.error.issues[0]?.message);
    const parameters = new URLSearchParams({
        q: parsed.data.query,
        offset: String(parsed.data.offset),
        ...(refresh ? { refresh: '1' } : {}),
    });
    const response = await fetch(`/api/artists/search?${parameters}`, {
        signal,
    });
    const page = readArtistPage(await readCatalogResponse(response));
    return {
        items: page.artists,
        nextOffset: page.nextOffset,
        ...(page.cacheState ? { cacheState: page.cacheState } : {}),
        ...(page.cachedAt ? { cachedAt: page.cachedAt } : {}),
    };
}

async function requestAlbumPage(
    query: string,
    offset: number,
    signal: AbortSignal,
    refresh = false,
): Promise<SearchPage<Album>> {
    const parsed = albumSearchSchema.safeParse({
        query,
        artist: '',
        album: '',
        offset,
    });
    if (!parsed.success) throw validationError(parsed.error.issues[0]?.message);
    const parameters = new URLSearchParams({
        q: parsed.data.query,
        offset: String(parsed.data.offset),
        ...(refresh ? { refresh: '1' } : {}),
    });
    const response = await fetch(`/api/albums/search?${parameters}`, {
        signal,
    });
    const page = readAlbumPage(await readCatalogResponse(response));
    return {
        items: page.albums,
        nextOffset: page.nextOffset,
        ...(page.cacheState ? { cacheState: page.cacheState } : {}),
        ...(page.cachedAt ? { cachedAt: page.cachedAt } : {}),
    };
}

function mergeSearchPage<T extends { id: string }>(
    previous: SearchResults<T>,
    items: T[],
    nextOffset: number | null,
    offset: number,
): SearchResults<T> {
    let accumulatedItems = items;
    if (offset > 0) {
        const ids = new Set(previous.items.map((item) => item.id));
        accumulatedItems = [
            ...previous.items,
            ...items.filter((item) => !ids.has(item.id)),
        ];
    }
    return {
        items: accumulatedItems,
        nextOffset,
        status: 'success',
        error: '',
        failedOffset: 0,
        ...(previous.cacheState ? { cacheState: previous.cacheState } : {}),
        ...(previous.cachedAt ? { cachedAt: previous.cachedAt } : {}),
    };
}

export function CatalogSearch({ initialQuery }: { initialQuery: string }) {
    const router = useRouter();
    const [query, setQuery] = useState(initialQuery);
    const {
        results: artists,
        search: searchArtists,
        reset: resetArtists,
    } = useCatalogSearch(query, requestArtistPage);
    const {
        results: albums,
        search: searchAlbums,
        reset: resetAlbums,
    } = useCatalogSearch(query, requestAlbumPage);
    const artistListRef = useListAnimation<HTMLUListElement>();
    const albumListRef = useListAnimation<HTMLUListElement>();
    const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
    const hasQuery = Boolean(query.trim());
    const returnTo = `/search?${new URLSearchParams({ q: query })}`;
    const [clearMessage, setClearMessage] = useState('');
    const [clearFailed, setClearFailed] = useState(false);
    const [clearing, setClearing] = useState(false);

    async function clearSavedSearches() {
        setClearing(true);
        setClearMessage('');
        setClearFailed(false);
        try {
            const response = await fetch('/api/search/cache', {
                method: 'DELETE',
            });
            if (!response.ok)
                throw new Error(
                    'Search history could not be cleared. Please retry.',
                );
            setClearMessage(
                'Cached searches cleared. Your Library and Wishlist were not changed.',
            );
        } catch (error) {
            setClearFailed(true);
            setClearMessage(
                error instanceof Error
                    ? error.message
                    : 'Search history could not be cleared. Please retry.',
            );
        } finally {
            setClearing(false);
        }
    }

    function invalidateSearches() {
        resetArtists();
        resetAlbums();
    }

    const searchBoth = useCallback(() => {
        void searchArtists(0);
        void searchAlbums(0);
    }, [searchAlbums, searchArtists]);

    useEffect(() => {
        if (!hasQuery) return;
        timer.current = setTimeout(searchBoth, 1000);
        return () => {
            if (timer.current !== null) clearTimeout(timer.current);
            timer.current = null;
        };
    }, [hasQuery, searchBoth]);

    function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (!hasQuery) return;
        if (timer.current !== null) clearTimeout(timer.current);
        timer.current = null;
        searchBoth();
    }

    /** Whether these results are loading, or waiting to search. */
    function isLoading<T>(results: SearchResults<T>) {
        return (
            results.status === 'loading' ||
            (hasQuery && results.status === 'idle')
        );
    }

    function statusMessage(
        kind: 'artists' | 'albums',
        results: SearchResults<Artist> | SearchResults<Album>,
    ) {
        if (results.status === 'loading' && results.items.length > 0)
            return results.cacheState === 'stale'
                ? `Showing cached ${kind} while refreshing from MusicBrainz...`
                : `Refreshing ${kind} from MusicBrainz...`;
        if (results.status === 'loading')
            return `Searching MusicBrainz for ${kind}...`;
        if (results.status === 'error' && results.items.length > 0)
            return `${results.error} ${
                results.cacheState && results.cacheState !== 'live'
                    ? 'Showing saved results from cache.'
                    : 'Keeping previous results visible.'
            }`;
        if (results.status === 'error') return results.error;
        if (results.status === 'success' && results.items.length === 0)
            return results.nextOffset === null
                ? `No ${kind} found.`
                : `No ${kind} on this page. More results may be available.`;
        if (results.status === 'success') {
            const noun = kind === 'artists' ? 'artist' : 'album';
            const plural = results.items.length === 1 ? '' : 's';
            const source =
                results.cacheState === 'stale'
                    ? ' Showing stale cached results.'
                    : results.cacheState === 'fresh'
                      ? ' Loaded saved results.'
                      : '';
            return `${results.items.length} ${noun}${plural} found.${source}`;
        }
        return hasQuery
            ? `Waiting to search for ${kind}...`
            : 'Enter an artist or album to search.';
    }

    return (
        <>
            <form className='search-form' onSubmit={submit}>
                <div className='search-field'>
                    <label htmlFor='query'>Artist or album</label>
                    <input
                        id='query'
                        value={query}
                        maxLength={200}
                        placeholder='e.g. radio kid'
                        onChange={(event) => {
                            invalidateSearches();
                            setQuery(event.target.value);
                        }}
                    />
                </div>
                <div className='search-actions'>
                    <Button
                        type='submit'
                        pending={
                            isRunning(artists, 'search') ||
                            isRunning(albums, 'search')
                        }
                        disabled={!hasQuery}
                    >
                        Search
                    </Button>
                    <Button
                        type='button'
                        variant='outline'
                        className='h-auto min-h-9 max-w-full min-w-0 whitespace-normal py-2'
                        pending={clearing}
                        disabled={
                            artists.status === 'loading' ||
                            albums.status === 'loading'
                        }
                        onClick={() => void clearSavedSearches()}
                    >
                        Clear cached searches
                    </Button>
                </div>
            </form>
            {clearMessage && (
                <p
                    className='search-status'
                    role={clearFailed ? 'alert' : 'status'}
                    aria-live={clearFailed ? 'assertive' : 'polite'}
                >
                    {clearMessage}
                </p>
            )}

            <section
                className='search-result-section'
                aria-labelledby='artist-results-heading'
                aria-busy={isLoading(artists)}
            >
                <h2 id='artist-results-heading'>Artists</h2>
                <p
                    className='search-status'
                    role={artists.status === 'error' ? 'alert' : 'status'}
                    aria-live={
                        artists.status === 'error' ? 'assertive' : 'polite'
                    }
                >
                    {isLoading(artists) ? (
                        <LoadingStatusText>
                            {statusMessage('artists', artists)}
                        </LoadingStatusText>
                    ) : (
                        statusMessage('artists', artists)
                    )}
                </p>
                {hasQuery && (
                    <Button
                        variant='outline'
                        className='h-auto min-h-9 max-w-full min-w-0 whitespace-normal py-2'
                        type='button'
                        pending={isRunning(artists, 'refresh')}
                        disabled={artists.status === 'loading'}
                        onClick={() => void searchArtists(0, true)}
                    >
                        Refresh artist results
                    </Button>
                )}
                {artists.status === 'error' &&
                    (artists.items.length === 0 ||
                        artists.failedOffset > 0) && (
                        <Button
                            variant='outline'
                            type='button'
                            onClick={() =>
                                void searchArtists(artists.failedOffset)
                            }
                        >
                            Retry artist search
                        </Button>
                    )}
                {artists.items.length > 0 && (
                    <ul
                        ref={artistListRef}
                        className='results browse-results artist-results'
                        aria-label='Artist results'
                    >
                        {artists.items.map((item) => (
                            <li key={item.id}>
                                <Link
                                    className='album-card'
                                    href={`/artists/${item.id}`}
                                >
                                    <span>
                                        <span className='browse-badge'>
                                            Artist
                                        </span>
                                        <strong>{item.name}</strong>
                                        <span className='muted block'>
                                            {[
                                                item.disambiguation,
                                                item.type,
                                                item.country,
                                            ]
                                                .filter(Boolean)
                                                .join(' · ')}
                                        </span>
                                    </span>
                                </Link>
                            </li>
                        ))}
                    </ul>
                )}
                {isLoading(artists) && (
                    <BrowseCardSkeletons
                        count={skeletonCardCount}
                        artwork={false}
                        badge
                        continued={artists.items.length > 0}
                    />
                )}
                {artists.nextOffset !== null && artists.status !== 'error' && (
                    <Button
                        variant='outline'
                        className='h-auto min-h-9 max-w-full min-w-0 whitespace-normal py-2'
                        type='button'
                        pending={isRunning(artists, 'more')}
                        disabled={artists.status === 'loading'}
                        onClick={() => {
                            const offset = artists.nextOffset;
                            if (offset !== null) void searchArtists(offset);
                        }}
                    >
                        Load more artists
                    </Button>
                )}
            </section>

            <section
                className='search-result-section'
                aria-labelledby='album-results-heading'
                aria-busy={isLoading(albums)}
            >
                <h2 id='album-results-heading'>Albums</h2>
                <p
                    className='search-status'
                    role={albums.status === 'error' ? 'alert' : 'status'}
                    aria-live={
                        albums.status === 'error' ? 'assertive' : 'polite'
                    }
                >
                    {isLoading(albums) ? (
                        <LoadingStatusText>
                            {statusMessage('albums', albums)}
                        </LoadingStatusText>
                    ) : (
                        statusMessage('albums', albums)
                    )}
                </p>
                {hasQuery && (
                    <Button
                        variant='outline'
                        className='h-auto min-h-9 max-w-full min-w-0 whitespace-normal py-2'
                        type='button'
                        pending={isRunning(albums, 'refresh')}
                        disabled={albums.status === 'loading'}
                        onClick={() => void searchAlbums(0, true)}
                    >
                        Refresh album results
                    </Button>
                )}
                {albums.status === 'error' &&
                    (albums.items.length === 0 || albums.failedOffset > 0) && (
                        <Button
                            variant='outline'
                            type='button'
                            onClick={() =>
                                void searchAlbums(albums.failedOffset)
                            }
                        >
                            Retry album search
                        </Button>
                    )}
                {albums.items.length > 0 && (
                    <ul
                        ref={albumListRef}
                        className='results browse-results'
                        aria-label='Album results'
                    >
                        {albums.items.map((item) => (
                            <li key={item.id}>
                                <div
                                    className='album-card clickable-card'
                                    onClick={(event) => {
                                        if (
                                            isCardInteractiveTarget(
                                                event.target,
                                            )
                                        )
                                            return;
                                        router.push(
                                            albumHref(item.id, returnTo),
                                        );
                                    }}
                                >
                                    <AlbumArtwork id={item.id} transition />
                                    <span>
                                        <span className='browse-badge'>
                                            Album
                                        </span>
                                        <Link
                                            className='card-primary-link'
                                            href={albumHref(item.id, returnTo)}
                                            aria-label={`${item.title} ${item.artist}${item.year ? ` · ${item.year}` : ''}`}
                                        >
                                            <strong>{item.title}</strong>
                                        </Link>
                                        <span className='muted block'>
                                            <ArtistCredits
                                                credits={item.credits}
                                                fallback={item.artist}
                                            />
                                            {item.year ? ' · ' : ''}
                                            {item.year}
                                        </span>
                                    </span>
                                </div>
                            </li>
                        ))}
                    </ul>
                )}
                {isLoading(albums) && (
                    <BrowseCardSkeletons
                        count={skeletonCardCount}
                        badge
                        continued={albums.items.length > 0}
                    />
                )}
                {albums.nextOffset !== null && albums.status !== 'error' && (
                    <Button
                        variant='outline'
                        className='h-auto min-h-9 max-w-full min-w-0 whitespace-normal py-2'
                        type='button'
                        pending={isRunning(albums, 'more')}
                        disabled={albums.status === 'loading'}
                        onClick={() => {
                            const offset = albums.nextOffset;
                            if (offset !== null) void searchAlbums(offset);
                        }}
                    >
                        Load more albums
                    </Button>
                )}
            </section>
        </>
    );
}
