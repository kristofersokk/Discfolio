'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { FormEvent, MouseEvent, RefObject } from 'react';
import type { Album } from '@/catalog/musicbrainz-albums';
import type { Artist } from '@/catalog/musicbrainz-artists';
import { albumSearchSchema, artistSearchSchema } from '@/catalog/schemas';
import { Button } from '@/components/atoms/button';
import { Spinner } from '@/components/atoms/spinner';
import { albumHref, artistHref } from '@/app/detail-navigation';
import { AlbumArtwork } from '@/app/album-artwork';
import {
    BrowseCardSkeletons,
    LoadingStatusText,
} from '@/app/browse-card-skeleton';
import { ArtistCredits } from '@/components/molecules/artist-credits';
import { SavedBadges } from '@/components/molecules/saved-badges';
import { isCardInteractiveTarget } from '@/app/card-navigation';
import { useListAnimation } from '@/app/list-animation';
import { ReadableError, readableMessage } from '@/app/readable-error';
import { focusAfterRetry } from '@/app/retry-focus';
import {
    SavedAlbumsError,
    SavedAlbumsStatus,
    savedStateOf,
    useSavedAlbums,
} from '@/app/saved-albums';
import {
    readAlbumPage,
    readArtistPage,
    readCatalogResponse,
} from '@/app/catalog-response';
import { LoadMoreButton } from './load-more-button';
import { timeAgo } from './time-ago';

type SearchStatus = 'idle' | 'loading' | 'success' | 'error';

/**
 * Why a page is requested: `search` and `more` accept a saved page, while
 * `submit` (the Search button) and `refresh` (a saved page that turned out
 * stale) ask for a fresh one.
 */
type SearchAction = 'search' | 'submit' | 'refresh' | 'more';

type SearchRequest = { action: SearchAction; offset: number };

type SearchResults<T> = {
    items: T[];
    nextOffset: number | null;
    status: SearchStatus;
    error: string;
    /** Whether a page has arrived, even one without items. */
    loaded: boolean;
    /** When each page that came from the saved searches was saved, by offset. */
    savedAt: Record<number, string>;
    /** The offsets of the pages that lost items. */
    incompletePages: number[];
    /** The latest page request: the running one, or the one that failed. */
    request?: SearchRequest;
};

type SearchPage<T> = {
    items: T[];
    nextOffset: number | null;
    /** Whether an item of the page could not be read. */
    incomplete?: boolean;
    cacheState?: 'live' | 'fresh' | 'stale';
    cachedAt?: string;
    /** Fresh results were asked for but failed: this is the saved page. */
    refreshFailed?: boolean;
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
        loaded: false,
        savedAt: {},
        incompletePages: [],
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
        async function searchPage(action: SearchAction, offset = 0) {
            const refresh = action === 'submit' || action === 'refresh';
            const requestId = ++sequence.current;
            controller.current?.abort();
            const currentController = new AbortController();
            controller.current = currentController;
            setResults((previous) => ({
                ...previous,
                error: '',
                status: 'loading',
                request: { action, offset },
            }));
            try {
                const page = await requestPage(
                    query,
                    offset,
                    currentController.signal,
                    refresh,
                );
                if (requestId !== sequence.current) return;
                if (page.refreshFailed) {
                    // Results on the page stay; without any, the saved ones
                    // show. The request is kept for Retry.
                    setResults((previous) => ({
                        ...(previous.loaded
                            ? previous
                            : mergeSearchPage(previous, page, offset)),
                        status: 'error',
                        request: { action, offset },
                    }));
                    return;
                }
                setResults((previous) =>
                    mergeSearchPage(previous, page, offset),
                );
                if (!refresh && page.cacheState === 'stale')
                    void searchPage('refresh', offset);
            } catch (error) {
                if (
                    requestId !== sequence.current ||
                    currentController.signal.aborted
                )
                    return;
                setResults((previous) => ({
                    ...previous,
                    error: readableMessage(
                        error,
                        'The catalog request failed. Please retry.',
                    ),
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

/** Whether this kind of request for the results is running. */
function isRunning<T>(results: SearchResults<T>, action: SearchAction) {
    return results.status === 'loading' && results.request?.action === action;
}

/** How many skeleton cards stand in for the next page of results. */
const skeletonCardCount = 3;

function validationError(message: string | undefined) {
    return new ReadableError(message ?? 'Invalid search input.');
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
        incomplete: page.incomplete ?? false,
        ...(page.cacheState ? { cacheState: page.cacheState } : {}),
        ...(page.cachedAt ? { cachedAt: page.cachedAt } : {}),
        ...(page.refreshFailed ? { refreshFailed: true } : {}),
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
        incomplete: page.incomplete ?? false,
        ...(page.cacheState ? { cacheState: page.cacheState } : {}),
        ...(page.cachedAt ? { cachedAt: page.cachedAt } : {}),
        ...(page.refreshFailed ? { refreshFailed: true } : {}),
    };
}

function mergeSearchPage<T extends { id: string }>(
    previous: SearchResults<T>,
    page: SearchPage<T>,
    offset: number,
): SearchResults<T> {
    // The first page starts the list, and what is known of its pages, again.
    const items = offset > 0 ? previous.items : [];
    const savedAt = offset > 0 ? { ...previous.savedAt } : {};
    if (page.cacheState !== 'live' && page.cachedAt)
        savedAt[offset] = page.cachedAt;
    else delete savedAt[offset];
    const incompletePages = (offset > 0 ? previous.incompletePages : []).filter(
        (other) => other !== offset,
    );
    if (page.incomplete) incompletePages.push(offset);
    const ids = new Set(items.map((item) => item.id));
    return {
        items: [...items, ...page.items.filter((item) => !ids.has(item.id))],
        nextOffset: page.nextOffset,
        status: 'success',
        error: '',
        loaded: true,
        savedAt,
        incompletePages,
    };
}

/** Whether these results are loading, or waiting to search. */
function isLoading<T>(results: SearchResults<T>, hasQuery: boolean) {
    return (
        results.status === 'loading' || (hasQuery && results.status === 'idle')
    );
}

/**
 * Whether a page is missing because its request failed. A failed refresh is
 * not one: the results it would have replaced are still there.
 */
function hasFailedPage<T>(results: SearchResults<T>) {
    return (
        results.status === 'error' &&
        (!results.loaded || results.request?.action === 'more')
    );
}

/**
 * The line above a section's results: how many there are, when they were saved
 * and how their refresh goes. While there is nothing to say this about, it
 * holds the loading status or the error, whose Retry follows the line.
 *
 * The line is one status element whose content changes, because screen readers
 * may not announce a status element that is new to the page.
 */
function SearchStatusLine<T>({
    kind,
    results,
    hasQuery,
    lineRef: line,
    retryRef,
    onRetry,
}: {
    kind: 'artist' | 'album';
    results: SearchResults<T>;
    hasQuery: boolean;
    /** The line itself, which takes the focus of a Retry that goes away. */
    lineRef: RefObject<HTMLDivElement | null>;
    /** The Retry of a page that failed to load. */
    retryRef: RefObject<HTMLButtonElement | null>;
    onRetry: (request: SearchRequest) => void;
}) {
    const retry = (event: MouseEvent<HTMLElement>) => {
        if (!results.request) return;
        focusAfterRetry(event.currentTarget, line.current);
        onRetry(results.request);
    };

    return (
        <>
            <div
                ref={line}
                className='search-status'
                role='status'
                aria-live='polite'
                tabIndex={-1}
            >
                <SearchStatusContent
                    kind={kind}
                    results={results}
                    hasQuery={hasQuery}
                    onRetry={retry}
                />
            </div>
            {hasFailedPage(results) && (
                <Button
                    ref={retryRef}
                    variant='outline'
                    type='button'
                    onClick={retry}
                >
                    Retry {kind} search
                </Button>
            )}
            {/* Outside the line, and there before its text, so that it is
                announced once instead of with every page. */}
            <p
                className='search-status'
                data-slot='unreadable-note'
                aria-live='polite'
            >
                {results.incompletePages.length > 0 &&
                    `Some ${kind}s from MusicBrainz could not be read.`}
            </p>
        </>
    );
}

function SearchStatusContent<T>({
    kind,
    results,
    hasQuery,
    onRetry,
}: {
    kind: 'artist' | 'album';
    results: SearchResults<T>;
    hasQuery: boolean;
    onRetry: (event: MouseEvent<HTMLElement>) => void;
}) {
    const { status, loaded, items } = results;

    if (hasFailedPage(results))
        return (
            <span role='alert'>
                {results.error}
                {loaded && ' Keeping previous results visible.'}
            </span>
        );

    if (!loaded || isRunning(results, 'more'))
        return isLoading(results, hasQuery) ? (
            <LoadingStatusText>
                {loaded
                    ? `Loading more ${kind}s from MusicBrainz...`
                    : status === 'loading'
                      ? `Searching MusicBrainz for ${kind}s...`
                      : `Waiting to search for ${kind}s...`}
            </LoadingStatusText>
        ) : (
            'Enter an artist or album to search.'
        );

    // Pages can be saved at different times: the oldest one counts.
    const savedAt = Object.values(results.savedAt).toSorted()[0];
    return (
        <>
            {items.length > 0
                ? `${items.length} ${kind}${items.length === 1 ? '' : 's'} found`
                : results.nextOffset === null
                  ? `No ${kind}s found`
                  : `No ${kind}s on this page, but there may be more`}
            {savedAt && (
                <>
                    {' · Saved results from '}
                    <time dateTime={savedAt}>{timeAgo(savedAt)}</time>
                </>
            )}
            {status === 'loading' && (
                <>
                    {' · '}
                    <span className='whitespace-nowrap'>
                        <Spinner /> Refreshing
                    </span>
                </>
            )}
            {status === 'error' && (
                <>
                    {' · '}
                    <span className='whitespace-nowrap'>
                        <span role='alert'>Could not refresh</span>{' '}
                        <Button
                            variant='link'
                            size='inherit'
                            type='button'
                            aria-label={`Retry refreshing ${kind}s`}
                            onClick={onRetry}
                        >
                            Retry
                        </Button>
                    </span>
                </>
            )}
        </>
    );
}

/**
 * What gets the focus when a section's "Load more" is gone: the Retry that
 * replaces it, or else the first new result, or the last one without any new.
 */
function focusAfterLoadMore(
    retry: HTMLElement | null,
    section: HTMLElement | null,
    firstNew: number,
) {
    if (retry) return retry;
    const items = section?.querySelectorAll(
        '[data-slot="search-results"] > li',
    );
    const item = items?.[firstNew] ?? items?.[items.length - 1];
    return item?.querySelector('a');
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
    const artistSection = useRef<HTMLElement>(null);
    const albumSection = useRef<HTMLElement>(null);
    const artistLine = useRef<HTMLDivElement>(null);
    const albumLine = useRef<HTMLDivElement>(null);
    const artistRetry = useRef<HTMLButtonElement>(null);
    const albumRetry = useRef<HTMLButtonElement>(null);
    const [savedAttempt, setSavedAttempt] = useState(0);
    const saved = useSavedAlbums(savedAttempt);
    const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
    const hasQuery = Boolean(query.trim());
    const ownPath = `/search?${new URLSearchParams({ q: query })}`;
    function invalidateSearches() {
        resetArtists();
        resetAlbums();
    }

    const searchBoth = useCallback(
        (action: 'search' | 'submit') => {
            void searchArtists(action);
            void searchAlbums(action);
        },
        [searchAlbums, searchArtists],
    );

    useEffect(() => {
        if (!hasQuery) return;
        timer.current = setTimeout(() => searchBoth('search'), 1000);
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
        searchBoth('submit');
    }

    const artistsLoading = isLoading(artists, hasQuery);
    const albumsLoading = isLoading(albums, hasQuery);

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
                        // As tall as the field where it sits beside it.
                        className='min-[30.01rem]:h-full min-[30.01rem]:min-w-32'
                        // Not for a typed search: a pending button would
                        // also block Enter, which asks for fresh results.
                        pending={
                            isRunning(artists, 'submit') ||
                            isRunning(albums, 'submit')
                        }
                        disabled={!hasQuery}
                    >
                        Search
                    </Button>
                </div>
            </form>
            <section
                ref={artistSection}
                className='search-result-section'
                aria-labelledby='artist-results-heading'
                aria-busy={artistsLoading}
            >
                <h2 id='artist-results-heading'>Artists</h2>
                <SearchStatusLine
                    kind='artist'
                    results={artists}
                    hasQuery={hasQuery}
                    lineRef={artistLine}
                    retryRef={artistRetry}
                    onRetry={({ action, offset }) =>
                        void searchArtists(action, offset)
                    }
                />
                {artists.items.length > 0 && (
                    <ul
                        ref={artistListRef}
                        className='results browse-results artist-results'
                        aria-label='Artist results'
                        data-slot='search-results'
                    >
                        {artists.items.map((item) => (
                            <li key={item.id}>
                                <Link
                                    className='album-card'
                                    href={artistHref(item.id, ownPath)}
                                >
                                    <span>
                                        <strong>{item.name}</strong>{' '}
                                        <span className='browse-badge browse-type-badge'>
                                            Artist
                                        </span>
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
                {artistsLoading && (
                    <BrowseCardSkeletons
                        count={skeletonCardCount}
                        artwork={false}
                        badge
                        continued={artists.items.length > 0}
                    />
                )}
                <LoadMoreButton
                    shown={
                        artists.nextOffset !== null && !hasFailedPage(artists)
                    }
                    pending={isRunning(artists, 'more')}
                    disabled={artists.status === 'loading'}
                    count={artists.items.length}
                    focusAfter={(firstNew) =>
                        focusAfterLoadMore(
                            artistRetry.current,
                            artistSection.current,
                            firstNew,
                        )
                    }
                    onPress={() => {
                        const offset = artists.nextOffset;
                        if (offset !== null) void searchArtists('more', offset);
                    }}
                >
                    Load more artists
                </LoadMoreButton>
            </section>

            <section
                ref={albumSection}
                className='search-result-section'
                aria-labelledby='album-results-heading'
                aria-busy={albumsLoading}
            >
                <h2 id='album-results-heading'>Albums</h2>
                <SearchStatusLine
                    kind='album'
                    results={albums}
                    hasQuery={hasQuery}
                    lineRef={albumLine}
                    retryRef={albumRetry}
                    onRetry={({ action, offset }) =>
                        void searchAlbums(action, offset)
                    }
                />
                {/* Silent until a Retry, as the page opens without results. */}
                <SavedAlbumsStatus saved={saved} announced={savedAttempt > 0} />
                {albums.items.length > 0 && (
                    <SavedAlbumsError
                        saved={saved}
                        onRetry={(event) => {
                            focusAfterRetry(
                                event.currentTarget,
                                albumLine.current,
                            );
                            setSavedAttempt((value) => value + 1);
                        }}
                    />
                )}
                {albums.items.length > 0 && (
                    <ul
                        ref={albumListRef}
                        className='results browse-results'
                        aria-label='Album results'
                        data-slot='search-results'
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
                                            albumHref(item.id, ownPath),
                                        );
                                    }}
                                >
                                    <AlbumArtwork
                                        id={item.id}
                                        title={item.title}
                                        transition
                                    />
                                    <span>
                                        <Link
                                            className='card-primary-link'
                                            href={albumHref(item.id, ownPath)}
                                            aria-label={`${item.title} ${item.artist}${item.year ? ` · ${item.year}` : ''}`}
                                        >
                                            <strong>{item.title}</strong>
                                        </Link>{' '}
                                        <span className='browse-badge browse-type-badge'>
                                            Album
                                        </span>
                                        <span
                                            className='muted block'
                                            data-slot='card-artist'
                                        >
                                            <ArtistCredits
                                                credits={item.credits}
                                                fallback={item.artist}
                                                year={item.year}
                                                ownPath={ownPath}
                                            />
                                        </span>
                                        <SavedBadges
                                            {...savedStateOf(saved, item.id)}
                                        />
                                    </span>
                                </div>
                            </li>
                        ))}
                    </ul>
                )}
                {albumsLoading && (
                    <BrowseCardSkeletons
                        count={skeletonCardCount}
                        badge
                        continued={albums.items.length > 0}
                    />
                )}
                <LoadMoreButton
                    shown={albums.nextOffset !== null && !hasFailedPage(albums)}
                    pending={isRunning(albums, 'more')}
                    disabled={albums.status === 'loading'}
                    count={albums.items.length}
                    focusAfter={(firstNew) =>
                        focusAfterLoadMore(
                            albumRetry.current,
                            albumSection.current,
                            firstNew,
                        )
                    }
                    onPress={() => {
                        const offset = albums.nextOffset;
                        if (offset !== null) void searchAlbums('more', offset);
                    }}
                >
                    Load more albums
                </LoadMoreButton>
            </section>
        </>
    );
}
