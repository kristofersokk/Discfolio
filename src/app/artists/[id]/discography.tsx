'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { z } from 'zod';
import type { AlbumDetail, Artist } from '../../../catalog/musicbrainz';
import { albumIdSchema } from '../../../catalog/schemas';
import { albumMetadataSchema } from '../../../library/schemas';
import { AlbumArtwork } from '../../album-artwork';
import { ArtistCredits } from '../../artist-credits';
import { readCatalogResponse } from '../../catalog-response';

const artistSchema = z.object({
    id: albumIdSchema,
    name: z.string(),
    disambiguation: z.string().nullable(),
    type: z.string().nullable(),
    country: z.string().nullable(),
});
const pageSchema = z.object({
    albums: z.array(albumMetadataSchema),
    nextOffset: z.number().int().nonnegative().nullable(),
    total: z.number().int().nonnegative(),
});
type Discography = {
    artist: Artist | null;
    albums: AlbumDetail[];
    offset: number;
    total: number | null;
    complete: boolean;
    scroll: number;
};
const cache = new Map<string, Discography>();

function initial(id: string): Discography {
    return (
        cache.get(id) ?? {
            artist: null,
            albums: [],
            offset: 0,
            total: null,
            complete: false,
            scroll: 0,
        }
    );
}

export function ArtistDiscography({ id }: { id: string }) {
    const [data, setData] = useState<Discography>(() => initial(id));
    const [error, setError] = useState('');
    const [attempt, setAttempt] = useState(0);

    useEffect(() => {
        const controller = new AbortController();
        let current = initial(id);
        if (current.scroll)
            requestAnimationFrame(() => window.scrollTo(0, current.scroll));
        async function load() {
            setError('');
            try {
                if (!current.artist) {
                    const response = await fetch(`/api/artists/${id}`, {
                        signal: controller.signal,
                    });
                    const parsed = artistSchema.safeParse(
                        await readCatalogResponse(response),
                    );
                    if (!parsed.success)
                        throw new Error(
                            'The catalog returned an invalid artist. Please retry.',
                        );
                    if (controller.signal.aborted) return;
                    current = { ...current, artist: parsed.data };
                    cache.set(id, current);
                    setData(current);
                }
                while (!current.complete) {
                    const response = await fetch(
                        `/api/artists/${id}/albums?offset=${current.offset}`,
                        { signal: controller.signal },
                    );
                    const parsed = pageSchema.safeParse(
                        await readCatalogResponse(response),
                    );
                    if (
                        !parsed.success ||
                        (parsed.data.nextOffset !== null &&
                            parsed.data.nextOffset <= current.offset)
                    )
                        throw new Error(
                            'The catalog returned an invalid discography page. Please retry.',
                        );
                    const page = parsed.data;
                    if (controller.signal.aborted) return;
                    const ids = new Set(
                        current.albums.map((album) => album.id),
                    );
                    current = {
                        ...current,
                        albums: [
                            ...current.albums,
                            ...page.albums.filter(
                                (album) => !ids.has(album.id),
                            ),
                        ],
                        offset: page.nextOffset ?? page.total,
                        total: page.total,
                        complete: page.nextOffset === null,
                    };
                    cache.set(id, current);
                    setData(current);
                }
            } catch (caught) {
                if (!controller.signal.aborted)
                    setError(
                        caught instanceof Error
                            ? caught.message
                            : 'Discography could not be loaded. Please retry.',
                    );
            }
        }
        void load();
        return () => controller.abort();
    }, [id, attempt]);

    const albums = [...data.albums].sort((a, b) => {
        if (a.year === null && b.year !== null) return 1;
        if (a.year !== null && b.year === null) return -1;
        return (
            (a.year ?? '').localeCompare(b.year ?? '') ||
            a.title.localeCompare(b.title)
        );
    });

    return (
        <section>
            <Link className='back-link' href='/search'>
                Back to search
            </Link>
            {data.artist && (
                <>
                    <h1>{data.artist.name}</h1>
                    <p className='muted'>
                        {[
                            data.artist.disambiguation,
                            data.artist.type,
                            data.artist.country,
                        ]
                            .filter(Boolean)
                            .join(' · ')}
                    </p>
                </>
            )}
            <h2>Discography</h2>
            <p className='search-status' role='status' aria-live='polite'>
                {data.complete
                    ? albums.length
                        ? 'Discography complete.'
                        : 'No albums found.'
                    : `Discography incomplete. ${data.total === null ? 'Loading catalog...' : `Loaded ${data.offset} of ${data.total} catalog entries.`}`}
            </p>
            {error && (
                <div role='alert'>
                    <p>{error}</p>
                    <button
                        type='button'
                        className='button secondary-button'
                        onClick={() => setAttempt((value) => value + 1)}
                    >
                        Retry
                    </button>
                </div>
            )}
            {albums.length > 0 && (
                <ul className='results' aria-label='Discography'>
                    {albums.map((album) => (
                        <li key={album.id}>
                            <div className='album-card'>
                                <AlbumArtwork id={album.id} />
                                <span>
                                    <Link
                                        href={`/albums/${album.id}?fromArtist=${id}`}
                                        onClick={() =>
                                            cache.set(id, {
                                                ...data,
                                                scroll: window.scrollY,
                                            })
                                        }
                                    >
                                        <strong>{album.title}</strong>
                                    </Link>
                                    <span className='muted block'>
                                        <ArtistCredits
                                            credits={album.credits}
                                            fallback={album.artist}
                                        />
                                        {album.year ? ` · ${album.year}` : ''}
                                    </span>
                                </span>
                            </div>
                        </li>
                    ))}
                </ul>
            )}
        </section>
    );
}
