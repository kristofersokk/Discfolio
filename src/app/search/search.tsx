'use client';

import { Tabs } from '@base-ui/react/tabs';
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
import { MetadataAttribution } from '../metadata-attribution';
import { isCardInteractiveTarget } from '../card-navigation';
import { useListAnimation } from '../list-animation';
import {
    readAlbumPage,
    readArtistPage,
    readCatalogResponse,
} from '../catalog-response';

type SearchStatus = 'idle' | 'loading' | 'success' | 'error';

export function AlbumSearch({
    initialSearch,
}: {
    initialSearch: {
        query: string;
        artist: string;
        album: string;
        artistQuery: string;
        advanced: boolean;
        tab: 'album' | 'artist';
    };
}) {
    const router = useRouter();
    const [query, setQuery] = useState(initialSearch.query);
    const [artist, setArtist] = useState(initialSearch.artist);
    const [album, setAlbum] = useState(initialSearch.album);
    const [advanced, setAdvanced] = useState(initialSearch.advanced);
    const [tab, setTab] = useState<'album' | 'artist'>(initialSearch.tab);
    const [artistQuery, setArtistQuery] = useState(initialSearch.artistQuery);
    const [artists, setArtists] = useState<Artist[]>([]);
    const [albums, setAlbums] = useState<Album[]>([]);
    const [nextOffset, setNextOffset] = useState<number | null>(null);
    const [status, setStatus] = useState<SearchStatus>('idle');
    const [message, setMessage] = useState('');
    const [failedOffset, setFailedOffset] = useState(0);
    const albumListRef = useListAnimation<HTMLUListElement>();
    const artistListRef = useListAnimation<HTMLUListElement>();
    const sequence = useRef(0);
    const controller = useRef<AbortController | null>(null);
    const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
    const hasTerms =
        tab === 'artist'
            ? Boolean(artistQuery.trim())
            : advanced
              ? Boolean(artist.trim() || album.trim())
              : Boolean(query.trim());
    const returnParams = new URLSearchParams({
        tab,
        q: query,
        artist,
        album,
        artistQuery,
        advanced: advanced ? '1' : '0',
    });
    const returnTo = `/search?${returnParams}`;

    function invalidate() {
        sequence.current += 1;
        controller.current?.abort();
        setAlbums([]);
        setArtists([]);
        setNextOffset(null);
        setStatus('idle');
        setMessage('');
    }

    const search = useCallback(
        async (offset: number) => {
            const requestId = ++sequence.current;
            controller.current?.abort();
            const currentController = new AbortController();
            controller.current = currentController;
            if (tab === 'artist') {
                const parsed = artistSearchSchema.safeParse({
                    query: artistQuery,
                    offset,
                });
                if (!parsed.success) {
                    setFailedOffset(offset);
                    setMessage(
                        parsed.error.issues[0]?.message ??
                            'Invalid search input.',
                    );
                    setStatus('error');
                    return;
                }
                setStatus('loading');
                setMessage('');
                try {
                    const parameters = new URLSearchParams({
                        q: parsed.data.query,
                        offset: String(offset),
                    });
                    const response = await fetch(
                        `/api/artists/search?${parameters}`,
                        { signal: currentController.signal },
                    );
                    const page = readArtistPage(
                        await readCatalogResponse(response),
                    );
                    if (requestId !== sequence.current) return;
                    setArtists((previous) => {
                        if (offset === 0) return page.artists;
                        const ids = new Set(previous.map((item) => item.id));
                        return [
                            ...previous,
                            ...page.artists.filter((item) => !ids.has(item.id)),
                        ];
                    });
                    setNextOffset(page.nextOffset);
                    setStatus('success');
                } catch (error) {
                    if (
                        requestId !== sequence.current ||
                        currentController.signal.aborted
                    )
                        return;
                    setFailedOffset(offset);
                    setMessage(
                        error instanceof Error
                            ? error.message
                            : 'The catalog request failed. Please retry.',
                    );
                    setStatus('error');
                }
                return;
            }
            const parsed = albumSearchSchema.safeParse({
                query: advanced ? '' : query,
                artist: advanced ? artist : '',
                album: advanced ? album : '',
                offset,
            });
            if (!parsed.success) {
                setFailedOffset(offset);
                setMessage(
                    parsed.error.issues[0]?.message ?? 'Invalid search input.',
                );
                setStatus('error');
                return;
            }
            const parameters = new URLSearchParams({
                offset: String(parsed.data.offset),
            });
            if (advanced) {
                parameters.set('artist', parsed.data.artist);
                parameters.set('album', parsed.data.album);
            } else {
                parameters.set('q', parsed.data.query);
            }
            setStatus('loading');
            setMessage('');
            try {
                const response = await fetch(
                    `/api/albums/search?${parameters}`,
                    {
                        signal: currentController.signal,
                    },
                );
                const page = readAlbumPage(await readCatalogResponse(response));
                if (requestId !== sequence.current) return;
                setAlbums((previous) => {
                    if (offset === 0) return page.albums;
                    const ids = new Set(previous.map((item) => item.id));
                    return [
                        ...previous,
                        ...page.albums.filter((item) => !ids.has(item.id)),
                    ];
                });
                setNextOffset(page.nextOffset);
                setStatus('success');
            } catch (error) {
                if (
                    requestId !== sequence.current ||
                    currentController.signal.aborted
                )
                    return;
                setFailedOffset(offset);
                setMessage(
                    error instanceof Error
                        ? error.message
                        : 'The catalog request failed. Please retry.',
                );
                setStatus('error');
            }
        },
        [advanced, album, artist, query, tab, artistQuery],
    );

    useEffect(() => {
        if (!hasTerms) return;
        timer.current = setTimeout(() => void search(0), 1000);
        return () => {
            if (timer.current !== null) clearTimeout(timer.current);
        };
    }, [hasTerms, search]);

    useEffect(
        () => () => {
            sequence.current += 1;
            controller.current?.abort();
        },
        [],
    );

    function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (!hasTerms) return;
        if (timer.current !== null) clearTimeout(timer.current);
        void search(0);
    }

    function selectSearchType(next: 'album' | 'artist') {
        if (tab === next) return;
        invalidate();
        if (next === 'album') {
            if (!advanced) setQuery(artistQuery);
        } else {
            setArtistQuery(advanced ? artist : query);
        }
        setTab(next);
    }

    return (
        <>
            <Tabs.Root
                className='segmented-tabs search-tabs'
                value={tab}
                onValueChange={(value) => {
                    if (value === 'album' || value === 'artist')
                        selectSearchType(value);
                }}
            >
                <Tabs.List
                    className='segmented-tabs-list'
                    aria-label='Search type'
                    activateOnFocus
                >
                    <Tabs.Tab className='segmented-tabs-tab' value='album'>
                        Album
                    </Tabs.Tab>
                    <Tabs.Tab className='segmented-tabs-tab' value='artist'>
                        Artist
                    </Tabs.Tab>
                </Tabs.List>
                <form className='search-form' onSubmit={submit}>
                    <Tabs.Panel className='segmented-tabs-panel' value='artist'>
                        <div className='search-field'>
                            <label htmlFor='artist-query'>Artist name</label>
                            <input
                                id='artist-query'
                                value={artistQuery}
                                maxLength={200}
                                onChange={(event) => {
                                    invalidate();
                                    setArtistQuery(event.target.value);
                                }}
                            />
                        </div>
                    </Tabs.Panel>
                    <Tabs.Panel className='segmented-tabs-panel' value='album'>
                        {advanced ? (
                            <>
                                <div className='search-field'>
                                    <label htmlFor='artist'>Artist</label>
                                    <input
                                        id='artist'
                                        value={artist}
                                        maxLength={200}
                                        onChange={(event) => {
                                            invalidate();
                                            setArtist(event.target.value);
                                        }}
                                    />
                                </div>
                                <div className='search-field'>
                                    <label htmlFor='album'>Album</label>
                                    <input
                                        id='album'
                                        value={album}
                                        maxLength={200}
                                        onChange={(event) => {
                                            invalidate();
                                            setAlbum(event.target.value);
                                        }}
                                    />
                                </div>
                            </>
                        ) : (
                            <div className='search-field'>
                                <label htmlFor='query'>Artist or album</label>
                                <input
                                    id='query'
                                    value={query}
                                    maxLength={200}
                                    placeholder='e.g. radio kid'
                                    onChange={(event) => {
                                        invalidate();
                                        setQuery(event.target.value);
                                    }}
                                />
                            </div>
                        )}
                    </Tabs.Panel>
                    <div className='search-actions'>
                        <Button
                            className='button h-auto text-base'
                            type='submit'
                            disabled={!hasTerms}
                        >
                            Search
                        </Button>
                        {tab === 'album' && (
                            <button
                                className='button secondary-button'
                                type='button'
                                onClick={() => {
                                    invalidate();
                                    setAdvanced(!advanced);
                                }}
                            >
                                {advanced
                                    ? 'Use simple search'
                                    : 'Advanced search'}
                            </button>
                        )}
                    </div>
                </form>
            </Tabs.Root>

            <div className='search-status' role='status' aria-live='polite'>
                {status === 'idle' &&
                    (hasTerms
                        ? 'Waiting to search...'
                        : tab === 'artist'
                          ? 'Enter an artist to search.'
                          : 'Enter an artist or album to search.')}
                {status === 'loading' && 'Searching MusicBrainz...'}
                {status === 'success' &&
                    (tab === 'artist'
                        ? artists.length === 0
                        : albums.length === 0) &&
                    (nextOffset === null
                        ? `No ${tab === 'artist' ? 'artists' : 'albums'} found.`
                        : 'No results on this page. More results may be available.')}
                {status === 'error' && message}
            </div>
            {status === 'error' && (
                <button
                    className='button secondary-button'
                    type='button'
                    onClick={() => void search(failedOffset)}
                >
                    Retry
                </button>
            )}
            {albums.length > 0 && (
                <ul
                    ref={albumListRef}
                    className='results browse-results'
                    aria-label='Album results'
                >
                    {albums.map((item) => (
                        <li key={item.id}>
                            <div
                                className='album-card clickable-card'
                                onClick={(event) => {
                                    if (isCardInteractiveTarget(event.target))
                                        return;
                                    router.push(albumHref(item.id, returnTo));
                                }}
                            >
                                <AlbumArtwork id={item.id} transition />
                                <span>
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
                                    <MetadataAttribution
                                        sources={item.metadataSources}
                                        fields={
                                            item.credits?.length
                                                ? ['title', 'credits', 'year']
                                                : ['title', 'artist', 'year']
                                        }
                                    />
                                </span>
                            </div>
                        </li>
                    ))}
                </ul>
            )}
            {artists.length > 0 && (
                <ul
                    ref={artistListRef}
                    className='results browse-results artist-results'
                    aria-label='Artist results'
                >
                    {artists.map((item) => (
                        <li key={item.id}>
                            <Link
                                className='album-card'
                                href={`/artists/${item.id}`}
                            >
                                <span>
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
            {nextOffset !== null && status !== 'error' && (
                <button
                    className='button secondary-button'
                    type='button'
                    disabled={status === 'loading'}
                    onClick={() => void search(nextOffset)}
                >
                    Load more
                </button>
            )}
        </>
    );
}
