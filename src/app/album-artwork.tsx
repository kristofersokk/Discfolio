'use client';

import { useEffect, useRef, useState, ViewTransition } from 'react';
import { z } from 'zod';
import { albumIdSchema } from '@/catalog/schemas';
import { Skeleton } from '@/components/atoms/skeleton';
import { MissingImage } from '@/components/atoms/missing-image';
import { FailedCover } from '@/components/molecules/failed-cover';
import { imageCache, type CachedImage } from '@/lib/image-cache';
import { focusAfterRetry, retryAreaProps } from './retry-focus';

type ArtworkState = CachedImage;

const artworkCache = imageCache;

function artworkKey(artwork: ArtworkState): string {
    return `${artwork.source}\u0000${artwork.revision}`;
}

const editionSchema = z.union([z.literal('standard'), z.uuid()]);

export function AlbumArtwork({
    id,
    title,
    edition,
    release,
    revision = 0,
    transition = false,
}: {
    id: string;
    /** The Album or Edition that the artwork is of. */
    title: string;
    edition?: string | undefined;
    release?: string | undefined;
    revision?: number;
    transition?: boolean;
}) {
    const source = `/api/albums/${encodeURIComponent(id)}/artwork?${new URLSearchParams(
        {
            ...(edition ? { edition } : {}),
            ...(release ? { release } : {}),
        },
    )}`;
    const activeKey = `${source}\u0000${revision}`;
    const activeKeyRef = useRef(activeKey);
    const frame = useRef<HTMLDivElement>(null);
    const [displayed, setDisplayed] = useState<ArtworkState | null>(
        () => artworkCache.get(activeKey) ?? null,
    );
    const [artwork, setArtwork] = useState<ArtworkState | null>(displayed);
    const [previous, setPrevious] = useState<ArtworkState | null>(null);
    const [attempt, setAttempt] = useState(0);
    const validId = albumIdSchema.safeParse(id).success;
    const validEdition =
        edition === undefined || editionSchema.safeParse(edition).success;
    const validRelease =
        release === undefined || albumIdSchema.safeParse(release).success;
    const identifiersValid = validId && validEdition && validRelease;

    useEffect(() => {
        activeKeyRef.current = activeKey;
    }, [activeKey]);

    useEffect(() => {
        const retained = [displayed, previous].filter(
            (item): item is ArtworkState => item !== null && item.url !== null,
        );
        for (const item of retained)
            artworkCache.retain(artworkKey(item), item);
        return () => {
            for (const item of retained)
                artworkCache.release(artworkKey(item), item);
        };
    }, [displayed, previous]);

    useEffect(() => {
        if (!previous) return;
        const preference = window.matchMedia(
            '(prefers-reduced-motion: reduce)',
        );
        const clearPreviousWhenReduced = () => {
            if (preference.matches) setPrevious(null);
        };
        clearPreviousWhenReduced();
        preference.addEventListener('change', clearPreviousWhenReduced);
        return () =>
            preference.removeEventListener('change', clearPreviousWhenReduced);
    }, [previous]);

    useEffect(() => {
        const controller = new AbortController();
        let fetchedArtwork: ArtworkState | null = null;
        if (!identifiersValid) return () => controller.abort();

        void (async () => {
            const key = `${source}\u0000${revision}`;
            const cached = artworkCache.get(key);
            if (cached) {
                setArtwork(cached);
                return;
            }
            try {
                const response = await fetch(source, {
                    signal: controller.signal,
                });
                const contentType = response.headers.get('content-type') ?? '';
                if (!response.ok || !contentType.startsWith('image/')) {
                    // The browser keeps a request open while its answer has a
                    // body that is neither read nor cancelled.
                    await response.body?.cancel();
                    if (controller.signal.aborted) return;
                    setDisplayed(null);
                    setPrevious(null);
                    setArtwork({
                        source,
                        revision,
                        url: null,
                        error:
                            response.status === 404
                                ? 'missing'
                                : response.ok || response.status === 503
                                  ? 'network'
                                  : 'storage',
                    });
                    return;
                }
                const data = await response.blob();
                if (controller.signal.aborted) return;
                const result = {
                    source,
                    revision,
                    url: URL.createObjectURL(data),
                    error: null,
                } satisfies ArtworkState;
                fetchedArtwork = result;
                setArtwork(result);
            } catch {
                if (!controller.signal.aborted) {
                    setDisplayed(null);
                    setPrevious(null);
                    setArtwork({
                        source,
                        revision,
                        url: null,
                        error: 'network',
                    });
                }
            }
        })();
        return () => {
            controller.abort();
            if (fetchedArtwork)
                artworkCache.discard(
                    artworkKey(fetchedArtwork),
                    fetchedArtwork,
                );
        };
    }, [attempt, id, identifiersValid, revision, source]);

    const result = !identifiersValid
        ? { source, revision, url: null, error: 'invalid' as const }
        : artwork?.source === source && artwork.revision === revision
          ? artwork
          : null;
    const error =
        result?.error === 'storage' ||
        result?.error === 'network' ||
        result?.error === 'invalid';
    const missing = result?.error === 'missing';
    const currentDisplayed =
        result?.url && displayed && artworkKey(displayed) === artworkKey(result)
            ? displayed
            : null;
    const displayedUrl = displayed?.url ?? null;
    const previousUrl = previous?.url ?? undefined;
    const candidate =
        result && result.url && !currentDisplayed
            ? { ...result, url: result.url }
            : null;
    const loading = !error && !missing && !displayed;
    const artworkFrame = (
        <div
            ref={frame}
            className='album-art'
            data-slot='album-artwork'
            data-album-id={id}
            aria-busy={loading ? true : undefined}
            {...retryAreaProps('Album artwork', error || attempt > 0)}
        >
            {!error && !missing && displayedUrl && (
                <>
                    {/* oxlint-disable-next-line nextjs/no-img-element */}
                    <img
                        className={`album-art-image${currentDisplayed && previous ? ' is-entering' : ''}`}
                        src={displayedUrl}
                        alt=''
                        width={250}
                        height={250}
                        loading='lazy'
                        referrerPolicy='no-referrer'
                    />
                    {currentDisplayed && previousUrl && previous && (
                        <div
                            aria-hidden='true'
                            className='album-art-image album-art-previous is-leaving'
                            style={{
                                backgroundImage: `url("${previousUrl}")`,
                            }}
                            onAnimationEnd={() => {
                                const oldKey = artworkKey(previous);
                                setPrevious((current) =>
                                    current && artworkKey(current) === oldKey
                                        ? null
                                        : current,
                                );
                            }}
                        />
                    )}
                </>
            )}
            {candidate && !error && !missing && (
                // Blob URLs bypass Next's persistent image cache so refreshed artwork appears immediately.
                // oxlint-disable-next-line nextjs/no-img-element
                <img
                    className='album-art-image album-art-preload'
                    src={candidate.url}
                    alt=''
                    width={250}
                    height={250}
                    loading='eager'
                    referrerPolicy='no-referrer'
                    onLoad={() => {
                        if (activeKeyRef.current !== artworkKey(candidate))
                            return;
                        const reducedMotion = window.matchMedia(
                            '(prefers-reduced-motion: reduce)',
                        ).matches;
                        setPrevious(
                            !reducedMotion &&
                                displayed &&
                                artworkKey(displayed) !== artworkKey(candidate)
                                ? displayed
                                : null,
                        );
                        setDisplayed(candidate);
                        artworkCache.set(artworkKey(candidate), candidate);
                    }}
                    onError={() => {
                        if (activeKeyRef.current !== artworkKey(candidate))
                            return;
                        artworkCache.forget(artworkKey(candidate), candidate);
                        setDisplayed(null);
                        setPrevious(null);
                        setArtwork({
                            source,
                            revision,
                            url: null,
                            error: 'network',
                        });
                    }}
                />
            )}
            {error ? (
                <FailedCover
                    className='album-art-error'
                    title={title}
                    urgent
                    message={
                        result.error === 'invalid'
                            ? 'Invalid artwork identifier.'
                            : result.error === 'storage'
                              ? 'Artwork storage failed. Please retry.'
                              : 'Artwork could not be loaded. Please retry.'
                    }
                    variant='link'
                    onRetry={
                        result.error === 'invalid'
                            ? undefined
                            : (event) => {
                                  focusAfterRetry(
                                      event.currentTarget,
                                      frame.current,
                                  );
                                  // Shows the Skeleton until the answer comes.
                                  setArtwork(null);
                                  setAttempt((value) => value + 1);
                              }
                    }
                />
            ) : missing ? (
                <MissingImage kind='album' />
            ) : (
                loading && <Skeleton className='album-art-skeleton' />
            )}
        </div>
    );
    return transition ? (
        <ViewTransition name={`album-${id}`} share='auto' default='none'>
            {artworkFrame}
        </ViewTransition>
    ) : (
        artworkFrame
    );
}
