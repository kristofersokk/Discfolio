'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import type { Album } from '../../catalog/musicbrainz';
import { albumSearchSchema } from '../../catalog/schemas';
import { AlbumArtwork } from '../album-artwork';
import { readAlbumPage, readCatalogResponse } from '../catalog-response';

type SearchStatus = 'idle' | 'loading' | 'success' | 'error';

export function AlbumSearch() {
    const [query, setQuery] = useState('');
    const [artist, setArtist] = useState('');
    const [album, setAlbum] = useState('');
    const [advanced, setAdvanced] = useState(false);
    const [albums, setAlbums] = useState<Album[]>([]);
    const [nextOffset, setNextOffset] = useState<number | null>(null);
    const [status, setStatus] = useState<SearchStatus>('idle');
    const [message, setMessage] = useState('');
    const [failedOffset, setFailedOffset] = useState(0);
    const sequence = useRef(0);
    const controller = useRef<AbortController | null>(null);
    const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
    const hasTerms = advanced
        ? Boolean(artist.trim() || album.trim())
        : Boolean(query.trim());

    function invalidate() {
        sequence.current += 1;
        controller.current?.abort();
        setAlbums([]);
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
        [advanced, album, artist, query],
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

    return (
        <>
            <form className='search-form' onSubmit={submit}>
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
                <div className='search-actions'>
                    <button
                        className='button'
                        type='submit'
                        disabled={!hasTerms}
                    >
                        Search
                    </button>
                    <button
                        className='button secondary-button'
                        type='button'
                        onClick={() => {
                            invalidate();
                            setAdvanced(!advanced);
                        }}
                    >
                        {advanced ? 'Use simple search' : 'Advanced search'}
                    </button>
                </div>
            </form>

            <div className='search-status' role='status' aria-live='polite'>
                {status === 'idle' &&
                    (hasTerms
                        ? 'Waiting to search...'
                        : 'Enter an artist or album to search.')}
                {status === 'loading' && 'Searching MusicBrainz...'}
                {status === 'success' &&
                    albums.length === 0 &&
                    (nextOffset === null
                        ? 'No albums found.'
                        : 'No albums on this page. More results may be available.')}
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
                <ul className='results' aria-label='Album results'>
                    {albums.map((item) => (
                        <li key={item.id}>
                            <Link
                                className='album-card'
                                href={`/albums/${item.id}`}
                            >
                                <AlbumArtwork id={item.id} />
                                <span>
                                    <strong>{item.title}</strong>
                                    <span className='muted block'>
                                        {item.artist}
                                        {item.year ? ` · ${item.year}` : ''}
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
