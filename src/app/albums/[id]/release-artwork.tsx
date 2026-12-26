'use client';

import Image from 'next/image';
import { useEffect, useState } from 'react';
import { Skeleton } from '@/components/atoms/skeleton';
import { Button } from '@/components/atoms/button';
import { imageCache, type CachedImage } from '@/lib/image-cache';

type ArtworkState =
    | { status: 'loading' }
    | { status: 'missing' }
    | { status: 'failed' }
    | { status: 'ready'; source: string };

function cachedState(key: string): ArtworkState | null {
    const cached = imageCache.get(key);
    if (cached?.url) return { status: 'ready', source: cached.url };
    return null;
}

export function ReleaseArtwork({
    releaseId,
    title,
    revision = 0,
}: {
    releaseId: string;
    title: string;
    /** Changes when the Release artwork may have been refreshed. */
    revision?: number;
}) {
    const source = `/api/releases/${encodeURIComponent(releaseId)}/artwork`;
    const key = `${source}\u0000${revision}`;
    const [attempt, setAttempt] = useState(0);
    const [loaded, setLoaded] = useState<{
        key: string;
        state: ArtworkState;
    } | null>(() => {
        const state = cachedState(key);
        return state ? { key, state } : null;
    });
    const artwork: ArtworkState =
        loaded?.key === key
            ? loaded.state
            : (cachedState(key) ?? { status: 'loading' });
    const readySource = artwork.status === 'ready' ? artwork.source : null;

    useEffect(() => {
        if (!readySource) return;
        imageCache.retain(key);
        return () =>
            imageCache.release(key, {
                source,
                revision,
                url: readySource,
                error: null,
            });
    }, [key, readySource, revision, source]);

    useEffect(() => {
        if (cachedState(key)) return;
        const controller = new AbortController();
        let entry: CachedImage | null = null;
        void (async () => {
            try {
                const response = await fetch(source, {
                    signal: controller.signal,
                });
                if (response.status === 404) {
                    setLoaded({ key, state: { status: 'missing' } });
                    return;
                }
                if (!response.ok) throw new Error('Artwork request failed.');
                const contentType = response.headers.get('content-type') ?? '';
                if (!contentType.startsWith('image/'))
                    throw new Error('Artwork response was not an image.');
                const url = URL.createObjectURL(await response.blob());
                if (controller.signal.aborted) {
                    URL.revokeObjectURL(url);
                    return;
                }
                entry = { source, revision, url, error: null };
                imageCache.set(key, entry);
                setLoaded({ key, state: { status: 'ready', source: url } });
            } catch {
                if (!controller.signal.aborted)
                    setLoaded({ key, state: { status: 'failed' } });
            }
        })();
        return () => {
            controller.abort();
            if (entry) imageCache.discard(key, entry);
        };
    }, [attempt, key, revision, source]);

    if (artwork.status === 'ready')
        return (
            <Image
                src={artwork.source}
                alt={`${title} Release front cover`}
                width={250}
                height={250}
                loading='lazy'
                unoptimized
                onError={() => {
                    const cached = imageCache.get(key);
                    if (cached) imageCache.forget(key, cached);
                    setLoaded({ key, state: { status: 'failed' } });
                }}
            />
        );
    if (artwork.status === 'missing')
        return (
            <div
                className='release-artwork-placeholder'
                role='img'
                aria-label='No exact Release artwork'
            >
                <span aria-hidden='true'>No exact cover</span>
            </div>
        );
    if (artwork.status === 'failed')
        return (
            <div
                className='release-artwork-error'
                role='group'
                aria-label={`${title} Release artwork`}
            >
                <span role='status'>Artwork could not be loaded.</span>
                <Button
                    variant='outline'
                    type='button'
                    onClick={() => {
                        setLoaded(null);
                        setAttempt((current) => current + 1);
                    }}
                >
                    Retry artwork
                </Button>
            </div>
        );
    return (
        <div className='release-artwork-loading' aria-busy='true'>
            <p className='sr-only' role='status'>
                Loading exact cover...
            </p>
            <Skeleton className='release-artwork-skeleton' />
        </div>
    );
}
