'use client';

import Image from 'next/image';
import { useEffect, useRef, useState } from 'react';
import { focusAfterRetry, retryAreaProps } from '@/app/retry-focus';
import { Skeleton } from '@/components/atoms/skeleton';
import { MissingImage } from '@/components/atoms/missing-image';
import { FailedCover } from '@/components/molecules/failed-cover';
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
    retryVariant = 'outline',
}: {
    releaseId: string;
    title: string;
    /** Changes when the Release artwork may have been refreshed. */
    revision?: number;
    /** `filled` where the cover sits inside an outlined box. */
    retryVariant?: 'outline' | 'filled';
}) {
    const source = `/api/releases/${encodeURIComponent(releaseId)}/artwork`;
    const key = `${source}\u0000${revision}`;
    const [attempt, setAttempt] = useState(0);
    const frame = useRef<HTMLDivElement>(null);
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
        const shown = { source, revision, url: readySource, error: null };
        imageCache.retain(key, shown);
        return () => imageCache.release(key, shown);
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
                const contentType = response.headers.get('content-type') ?? '';
                if (!response.ok || !contentType.startsWith('image/')) {
                    // The browser keeps a request open while its answer has a
                    // body that is neither read nor cancelled.
                    await response.body?.cancel();
                    if (response.status !== 404)
                        throw new Error('Artwork request failed.');
                    setLoaded({ key, state: { status: 'missing' } });
                    return;
                }
                const url = URL.createObjectURL(await response.blob());
                if (controller.signal.aborted) {
                    URL.revokeObjectURL(url);
                    return;
                }
                // Another component may have cached this key meanwhile; both
                // then show the same image.
                entry = imageCache.add(key, {
                    source,
                    revision,
                    url,
                    error: null,
                });
                const shown = entry.url ?? url;
                setLoaded({ key, state: { status: 'ready', source: shown } });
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

    return (
        // The frame stays while its content changes, so that it can keep the
        // focus of a pressed Retry.
        <div
            ref={frame}
            className='release-artwork'
            {...retryAreaProps(
                `${title} Release artwork`,
                artwork.status === 'failed' || attempt > 0,
            )}
        >
            {artwork.status === 'ready' ? (
                <Image
                    src={artwork.source}
                    alt={`${title} Release front cover`}
                    width={250}
                    height={250}
                    loading='lazy'
                    unoptimized
                    onError={() => {
                        // Forget only the image that failed, not a newer one.
                        imageCache.forget(key, {
                            source,
                            revision,
                            url: artwork.source,
                            error: null,
                        });
                        setLoaded({ key, state: { status: 'failed' } });
                    }}
                />
            ) : artwork.status === 'missing' ? (
                <MissingImage
                    kind='release'
                    className='release-artwork-placeholder'
                />
            ) : artwork.status === 'failed' ? (
                <FailedCover
                    className='release-artwork-error'
                    title={title}
                    message='Artwork could not be loaded.'
                    label='Retry artwork'
                    variant={retryVariant}
                    onRetry={(event) => {
                        focusAfterRetry(event.currentTarget, frame.current);
                        setLoaded(null);
                        setAttempt((current) => current + 1);
                    }}
                />
            ) : (
                <div className='release-artwork-loading' aria-busy='true'>
                    <p className='sr-only' role='status'>
                        Loading exact cover...
                    </p>
                    <Skeleton className='release-artwork-skeleton' />
                </div>
            )}
        </div>
    );
}
