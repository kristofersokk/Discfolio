'use client';

import { useEffect, useRef, useState, ViewTransition } from 'react';
import { z } from 'zod';
import { albumIdSchema } from '@/catalog/schemas';
import { Button } from '@/components/atoms/button';
import { Skeleton } from '@/components/atoms/skeleton';

type ArtworkState = {
    source: string;
    revision: number;
    url: string | null;
    error: 'invalid' | 'missing' | 'storage' | 'network' | null;
};

const artworkCache = new Map<string, ArtworkState>();
const artworkReferences = new Map<string, number>();

function artworkKey(artwork: ArtworkState): string {
    return `${artwork.source}\u0000${artwork.revision}`;
}

function revokeArtwork(artwork: ArtworkState): void {
    if (artwork.url?.startsWith('blob:')) URL.revokeObjectURL(artwork.url);
}

function revokeIfUnused(key: string, artwork: ArtworkState): void {
    if (!artworkReferences.has(key)) revokeArtwork(artwork);
}

function cachedArtwork(key: string): ArtworkState | undefined {
    const artwork = artworkCache.get(key);
    if (!artwork) return undefined;
    artworkCache.delete(key);
    artworkCache.set(key, artwork);
    return artwork;
}

function cacheArtwork(artwork: ArtworkState): void {
    const key = artworkKey(artwork);
    const replaced = artworkCache.get(key);
    artworkCache.delete(key);
    artworkCache.set(key, artwork);
    if (replaced && replaced.url !== artwork.url) revokeIfUnused(key, replaced);
    if (artworkCache.size > 64) {
        const oldestKey = artworkCache.keys().next().value;
        if (oldestKey) {
            const oldest = artworkCache.get(oldestKey);
            artworkCache.delete(oldestKey);
            if (oldest) revokeIfUnused(oldestKey, oldest);
        }
    }
}

function forgetArtwork(artwork: ArtworkState): void {
    const key = artworkKey(artwork);
    if (artworkCache.get(key)?.url === artwork.url) artworkCache.delete(key);
    revokeIfUnused(key, artwork);
}

const editionSchema = z.union([z.literal('standard'), z.uuid()]);

export function AlbumArtwork({
    id,
    edition,
    release,
    revision = 0,
    transition = false,
}: {
    id: string;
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
    const [displayed, setDisplayed] = useState<ArtworkState | null>(
        () => cachedArtwork(activeKey) ?? null,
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
        for (const item of retained) {
            const key = artworkKey(item);
            artworkReferences.set(key, (artworkReferences.get(key) ?? 0) + 1);
        }
        return () => {
            for (const item of retained) {
                const key = artworkKey(item);
                const remaining = (artworkReferences.get(key) ?? 1) - 1;
                if (remaining > 0) artworkReferences.set(key, remaining);
                else {
                    artworkReferences.delete(key);
                    if (artworkCache.get(key)?.url !== item.url)
                        revokeArtwork(item);
                }
            }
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
            const cached = cachedArtwork(key);
            if (cached) {
                setArtwork(cached);
                return;
            }
            try {
                const response = await fetch(source, {
                    signal: controller.signal,
                });
                if (!response.ok) {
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
                                : response.status === 503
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
            if (
                fetchedArtwork &&
                artworkCache.get(artworkKey(fetchedArtwork))?.url !==
                    fetchedArtwork.url
            )
                revokeIfUnused(artworkKey(fetchedArtwork), fetchedArtwork);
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
            className='album-art'
            data-slot='album-artwork'
            data-album-id={id}
            aria-busy={loading ? true : undefined}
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
                        cacheArtwork(candidate);
                    }}
                    onError={() => {
                        if (activeKeyRef.current !== artworkKey(candidate))
                            return;
                        forgetArtwork(candidate);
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
                <div className='album-art-error' role='alert'>
                    <span>
                        {result.error === 'invalid'
                            ? 'Invalid artwork identifier.'
                            : result.error === 'storage'
                              ? 'Artwork storage failed. Please retry.'
                              : 'Artwork could not be loaded. Please retry.'}
                    </span>
                    {result.error !== 'invalid' && (
                        <Button
                            type='button'
                            variant='link'
                            size='inherit'
                            className='text-xs'
                            aria-label='Retry artwork'
                            onClick={() => setAttempt((value) => value + 1)}
                        >
                            Retry
                        </Button>
                    )}
                </div>
            ) : missing ? (
                <span aria-hidden='true'>No artwork</span>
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
