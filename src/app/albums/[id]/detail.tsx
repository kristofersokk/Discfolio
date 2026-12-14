'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import type { Album } from '../../../catalog/musicbrainz';
import { AlbumArtwork } from '../../album-artwork';
import { readAlbum, readCatalogResponse } from '../../catalog-response';

export function AlbumDetail({ id }: { id: string }) {
    const [album, setAlbum] = useState<Album | null>(null);
    const [error, setError] = useState('');
    const [attempt, setAttempt] = useState(0);

    useEffect(() => {
        const controller = new AbortController();
        async function load() {
            setError('');
            try {
                const response = await fetch(
                    `/api/albums/${encodeURIComponent(id)}`,
                    {
                        signal: controller.signal,
                    },
                );
                const result = readAlbum(await readCatalogResponse(response));
                if (!controller.signal.aborted) setAlbum(result);
            } catch (caught) {
                if (!controller.signal.aborted) {
                    setError(
                        caught instanceof Error
                            ? caught.message
                            : 'The album could not be loaded. Please retry.',
                    );
                }
            }
        }
        void load();
        return () => controller.abort();
    }, [id, attempt]);

    return (
        <section className='album-detail'>
            <Link className='back-link' href='/search'>
                Back to search
            </Link>
            {album ? (
                <>
                    <AlbumArtwork key={album.id} id={album.id} />
                    <h1>{album.title}</h1>
                    <p className='muted'>
                        {album.artist}
                        {album.year ? ` · ${album.year}` : ''}
                    </p>
                    <p className='muted mt-6'>
                        Edition and collection management are coming soon.
                    </p>
                </>
            ) : error ? (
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
            ) : (
                <p className='search-status' role='status'>
                    Loading album...
                </p>
            )}
        </section>
    );
}
