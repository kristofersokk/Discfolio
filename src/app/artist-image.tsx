'use client';

import { useEffect, useRef, useState } from 'react';
import { z } from 'zod';
import { ArtistPortrait } from './artist-portrait';
import { focusAfterRetry, retryAreaProps } from './retry-focus';
import { Button } from '@/components/atoms/button';
import { MissingImage } from '@/components/atoms/missing-image';
import { Skeleton } from '@/components/atoms/skeleton';
import {
    imageCache,
    type CachedImage,
    type ImageCredit,
} from '@/lib/image-cache';

const creditSchema = z.object({
    credit: z.string().nullable(),
    license: z.string(),
    licenseUrl: z
        .url()
        .regex(/^https:\/\/creativecommons\.org\/(?:licenses|publicdomain)\//u)
        .nullable(),
    sourceUrl: z.url().startsWith('https://commons.wikimedia.org/wiki/File:'),
});

type ReadyImage = CachedImage & { url: string; credit: ImageCredit };

type ArtistImageState =
    | { status: 'loading' }
    | { status: 'missing' }
    | { status: 'failed' }
    | { status: 'ready'; image: ReadyImage };

function isReady(entry: CachedImage | undefined): entry is ReadyImage {
    return Boolean(entry?.url && entry.credit);
}

function cachedState(key: string): ArtistImageState | null {
    const cached = imageCache.get(key);
    return isReady(cached) ? { status: 'ready', image: cached } : null;
}

/** The Artist's image, or null when it has none. Throws when it failed to load. */
async function fetchArtistImage(
    source: string,
    signal: AbortSignal,
): Promise<ReadyImage | null> {
    const response = await fetch(source, { signal });
    try {
        if (response.status === 404) {
            await response.body?.cancel();
            return null;
        }
        if (!response.ok) throw new Error('Artist image request failed.');
        if (!(response.headers.get('content-type') ?? '').startsWith('image/'))
            throw new Error('Artist image response was not an image.');
        const credit = creditSchema.parse(
            JSON.parse(
                decodeURIComponent(
                    response.headers.get('X-Artist-Image-Credit') ?? '',
                ),
            ),
        );
        return {
            source,
            revision: 0,
            url: URL.createObjectURL(await response.blob()),
            error: null,
            credit,
        };
    } catch (error) {
        // The browser keeps a request open while its answer has a body that is
        // neither read nor cancelled.
        await response.body?.cancel();
        throw error;
    }
}

export function ArtistImage({
    id,
    name,
    look = 0,
}: {
    id: string;
    name: string;
    /** Another number looks again for an image that is not shown. */
    look?: number;
}) {
    const source = `/api/artists/${encodeURIComponent(id)}/image`;
    const key = `${source}\u0000portrait`;
    const [attempt, setAttempt] = useState(0);
    const frame = useRef<HTMLDivElement>(null);
    const [tookFocus, setTookFocus] = useState(false);
    // Remember which Artist the image belongs to, so a previous Artist's image
    // is never shown while the next one loads.
    const [loaded, setLoaded] = useState<{
        key: string;
        state: ArtistImageState;
    } | null>(null);
    const state: ArtistImageState =
        cachedState(key) ??
        (loaded?.key === key ? loaded.state : { status: 'loading' });
    const shown = state.status === 'ready' ? state.image : null;
    useEffect(() => {
        if (cachedState(key)) return;
        const controller = new AbortController();
        void (async () => {
            try {
                const image = await fetchArtistImage(source, controller.signal);
                if (controller.signal.aborted) {
                    if (image) URL.revokeObjectURL(image.url);
                    return;
                }
                // Another look than that of Retry removes a Retry too.
                const area = frame.current;
                if (area?.contains(document.activeElement)) {
                    area.focus({ preventScroll: true });
                    setTookFocus(true);
                }
                if (!image) {
                    setLoaded({ key, state: { status: 'missing' } });
                    return;
                }
                // Another component may have cached this key meanwhile; both
                // then show the same image.
                const cached = imageCache.add(key, image);
                setLoaded({
                    key,
                    state: {
                        status: 'ready',
                        image: isReady(cached) ? cached : image,
                    },
                });
            } catch {
                if (!controller.signal.aborted)
                    setLoaded({ key, state: { status: 'failed' } });
            }
        })();
        return () => controller.abort();
    }, [attempt, key, look, source]);
    useEffect(() => {
        if (!shown) return;
        imageCache.retain(key, shown);
        return () => imageCache.release(key, shown);
    }, [key, shown]);
    return (
        // The frame stays while its content changes, so that it can keep the
        // focus of a pressed Retry.
        <div
            ref={frame}
            className='artist-image'
            {...retryAreaProps(
                `${name} Artist image`,
                state.status === 'failed' || attempt > 0 || tookFocus,
            )}
        >
            {state.status === 'ready' ? (
                <ArtistPortrait
                    key={key}
                    name={name}
                    image={state.image}
                    onError={() => {
                        // An image that cannot be decoded is not kept, so Retry
                        // fetches it again.
                        imageCache.forget(key, state.image);
                        setLoaded({ key, state: { status: 'failed' } });
                    }}
                />
            ) : state.status === 'missing' ? (
                <MissingImage
                    kind='artist'
                    className='artist-portrait-placeholder'
                />
            ) : state.status === 'failed' ? (
                <div className='artist-portrait-error'>
                    <span role='status'>Artist image could not be loaded.</span>
                    <Button
                        variant='filled'
                        type='button'
                        onClick={(event) => {
                            focusAfterRetry(event.currentTarget, frame.current);
                            setLoaded(null);
                            setAttempt((current) => current + 1);
                        }}
                    >
                        Retry Artist image
                    </Button>
                </div>
            ) : (
                <div className='artist-portrait-loading' aria-busy='true'>
                    <p className='sr-only' role='status'>
                        Loading Artist image...
                    </p>
                    <Skeleton className='artist-portrait-skeleton' />
                </div>
            )}
        </div>
    );
}
