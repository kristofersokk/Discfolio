'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { formatLabels, type SavedAlbum } from '../library/schemas';
import { AlbumArtwork } from './album-artwork';
import { readLibrary, readLibraryResponse } from './library-response';

export function Library() {
    const [albums, setAlbums] = useState<SavedAlbum[] | null>(null);
    const [error, setError] = useState('');
    const [attempt, setAttempt] = useState(0);

    useEffect(() => {
        const controller = new AbortController();
        async function load() {
            setError('');
            try {
                const response = await fetch('/api/library', {
                    signal: controller.signal,
                });
                const result = readLibrary(await readLibraryResponse(response));
                if (!controller.signal.aborted) setAlbums(result);
            } catch (caught) {
                if (!controller.signal.aborted) {
                    setError(
                        caught instanceof Error
                            ? caught.message
                            : 'Library could not be loaded.',
                    );
                }
            }
        }
        void load();
        return () => controller.abort();
    }, [attempt]);

    if (error) {
        return (
            <div className='search-status' role='alert'>
                <p>{error}</p>
                <button
                    className='button secondary-button mt-4'
                    type='button'
                    onClick={() => setAttempt((value) => value + 1)}
                >
                    Retry
                </button>
            </div>
        );
    }
    if (!albums)
        return (
            <p className='search-status' role='status'>
                Loading Library...
            </p>
        );
    if (albums.length === 0) {
        return (
            <div className='empty-state'>
                <h2>Your library is empty</h2>
                <p>Find an album to get started.</p>
                <Link className='button' href='/search'>
                    Search albums
                </Link>
            </div>
        );
    }
    return (
        <ul className='results' aria-label='Library albums'>
            {albums.map((album) => (
                <li key={album.id}>
                    <Link className='album-card' href={`/albums/${album.id}`}>
                        <AlbumArtwork id={album.id} />
                        <span>
                            <strong>{album.title}</strong>
                            <span className='muted block'>
                                {album.artist}
                                {album.year ? ` · ${album.year}` : ''}
                            </span>
                            <span className='muted block'>
                                {album.formats
                                    .map((format) => formatLabels[format])
                                    .join(', ')}
                            </span>
                        </span>
                    </Link>
                </li>
            ))}
        </ul>
    );
}
