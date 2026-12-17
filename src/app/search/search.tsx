'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import type { Album, Artist } from '../../catalog/musicbrainz';
import { albumSearchSchema, artistSearchSchema } from '../../catalog/schemas';
import { Button } from '../../components/ui/button';
import { albumHref } from '../album-navigation';
import { AlbumArtwork } from '../album-artwork';
import { ArtistCredits } from '../artist-credits';
import { isCardInteractiveTarget } from '../card-navigation';
import { useListAnimation } from '../list-animation';
import {
    readAlbumPage,
    readArtistPage,
    readCatalogResponse,
} from '../catalog-response';

type SearchStatus = 'idle' | 'loading' | 'success' | 'error';

type SearchResults<T> = {
    items: T[];
    nextOffset: number | null;
    status: SearchStatus;
    error: string;
    failedOffset: number;
};

function emptyResults<T>(): SearchResults<T> {
    return {
        items: [],
        nextOffset: null,
        status: 'idle',
        error: '',
        failedOffset: 0,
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
    };
}

export function AlbumSearch({ initialQuery }: { initialQuery: string }) {
    const router = useRouter();
    const [query, setQuery] = useState(initialQuery);
    const [artists, setArtists] = useState<SearchResults<Artist>>(() =>
        emptyResults<Artist>(),
    );
    const [albums, setAlbums] = useState<SearchResults<Album>>(() =>
        emptyResults<Album>(),
    );
    const artistListRef = useListAnimation<HTMLUListElement>();
    const albumListRef = useListAnimation<HTMLUListElement>();
    const artistSequence = useRef(0);
    const albumSequence = useRef(0);
    const artistController = useRef<AbortController | null>(null);
    const albumController = useRef<AbortController | null>(null);
    const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
    const hasQuery = Boolean(query.trim());
    const returnTo = `/search?${new URLSearchParams({ q: query })}`;

    function invalidateSearches() {
        artistSequence.current += 1;
        albumSequence.current += 1;
        artistController.current?.abort();
        albumController.current?.abort();
        setArtists(emptyResults());
        setAlbums(emptyResults());
    }

    const searchArtists = useCallback(
        async (offset: number) => {
            const requestId = ++artistSequence.current;
            artistController.current?.abort();
            const currentController = new AbortController();
            artistController.current = currentController;
            const parsed = artistSearchSchema.safeParse({ query, offset });
            if (!parsed.success) {
                setArtists((previous) => ({
                    ...previous,
                    failedOffset: offset,
                    error:
                        parsed.error.issues[0]?.message ??
                        'Invalid search input.',
                    status: 'error',
                }));
                return;
            }
            setArtists((previous) => ({
                ...previous,
                error: '',
                status: 'loading',
            }));
            try {
                const parameters = new URLSearchParams({
                    q: parsed.data.query,
                    offset: String(parsed.data.offset),
                });
                const response = await fetch(
                    `/api/artists/search?${parameters}`,
                    { signal: currentController.signal },
                );
                const page = readArtistPage(
                    await readCatalogResponse(response),
                );
                if (requestId !== artistSequence.current) return;
                setArtists((previous) =>
                    mergeSearchPage(
                        previous,
                        page.artists,
                        page.nextOffset,
                        offset,
                    ),
                );
            } catch (error) {
                if (
                    requestId !== artistSequence.current ||
                    currentController.signal.aborted
                )
                    return;
                setArtists((previous) => ({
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
        [query],
    );

    const searchAlbums = useCallback(
        async (offset: number) => {
            const requestId = ++albumSequence.current;
            albumController.current?.abort();
            const currentController = new AbortController();
            albumController.current = currentController;
            const parsed = albumSearchSchema.safeParse({
                query,
                artist: '',
                album: '',
                offset,
            });
            if (!parsed.success) {
                setAlbums((previous) => ({
                    ...previous,
                    failedOffset: offset,
                    error:
                        parsed.error.issues[0]?.message ??
                        'Invalid search input.',
                    status: 'error',
                }));
                return;
            }
            setAlbums((previous) => ({
                ...previous,
                error: '',
                status: 'loading',
            }));
            try {
                const parameters = new URLSearchParams({
                    q: parsed.data.query,
                    offset: String(parsed.data.offset),
                });
                const response = await fetch(
                    `/api/albums/search?${parameters}`,
                    { signal: currentController.signal },
                );
                const page = readAlbumPage(await readCatalogResponse(response));
                if (requestId !== albumSequence.current) return;
                setAlbums((previous) =>
                    mergeSearchPage(
                        previous,
                        page.albums,
                        page.nextOffset,
                        offset,
                    ),
                );
            } catch (error) {
                if (
                    requestId !== albumSequence.current ||
                    currentController.signal.aborted
                )
                    return;
                setAlbums((previous) => ({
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
        [query],
    );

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

    useEffect(
        () => () => {
            artistSequence.current += 1;
            albumSequence.current += 1;
            artistController.current?.abort();
            albumController.current?.abort();
        },
        [],
    );

    function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (!hasQuery) return;
        if (timer.current !== null) clearTimeout(timer.current);
        timer.current = null;
        searchBoth();
    }

    function statusMessage(
        kind: 'artists' | 'albums',
        results: SearchResults<Artist> | SearchResults<Album>,
    ) {
        if (results.status === 'loading')
            return `Searching MusicBrainz for ${kind}...`;
        if (results.status === 'error') return results.error;
        if (results.status === 'success' && results.items.length === 0)
            return results.nextOffset === null
                ? `No ${kind} found.`
                : `No ${kind} on this page. More results may be available.`;
        if (results.status === 'success') {
            const noun = kind === 'artists' ? 'artist' : 'album';
            const plural = results.items.length === 1 ? '' : 's';
            return `${results.items.length} ${noun}${plural} found.`;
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
                        className='button h-auto text-base'
                        type='submit'
                        disabled={!hasQuery}
                    >
                        Search
                    </Button>
                </div>
            </form>

            <section
                className='search-result-section'
                aria-labelledby='artist-results-heading'
            >
                <h2 id='artist-results-heading'>Artists</h2>
                <p
                    className='search-status'
                    role={artists.status === 'error' ? 'alert' : 'status'}
                    aria-live={
                        artists.status === 'error' ? 'assertive' : 'polite'
                    }
                >
                    {statusMessage('artists', artists)}
                </p>
                {artists.status === 'error' && (
                    <button
                        className='button secondary-button'
                        type='button'
                        onClick={() => void searchArtists(artists.failedOffset)}
                    >
                        Retry artist search
                    </button>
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
                {artists.nextOffset !== null && artists.status !== 'error' && (
                    <button
                        className='button secondary-button'
                        type='button'
                        disabled={artists.status === 'loading'}
                        onClick={() => {
                            const offset = artists.nextOffset;
                            if (offset !== null) void searchArtists(offset);
                        }}
                    >
                        Load more artists
                    </button>
                )}
            </section>

            <section
                className='search-result-section'
                aria-labelledby='album-results-heading'
            >
                <h2 id='album-results-heading'>Albums</h2>
                <p
                    className='search-status'
                    role={albums.status === 'error' ? 'alert' : 'status'}
                    aria-live={
                        albums.status === 'error' ? 'assertive' : 'polite'
                    }
                >
                    {statusMessage('albums', albums)}
                </p>
                {albums.status === 'error' && (
                    <button
                        className='button secondary-button'
                        type='button'
                        onClick={() => void searchAlbums(albums.failedOffset)}
                    >
                        Retry album search
                    </button>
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
                                            {item.year ? ` · ${item.year}` : ''}
                                        </span>
                                    </span>
                                </div>
                            </li>
                        ))}
                    </ul>
                )}
                {albums.nextOffset !== null && albums.status !== 'error' && (
                    <button
                        className='button secondary-button'
                        type='button'
                        disabled={albums.status === 'loading'}
                        onClick={() => {
                            const offset = albums.nextOffset;
                            if (offset !== null) void searchAlbums(offset);
                        }}
                    >
                        Load more albums
                    </button>
                )}
            </section>
        </>
    );
}
