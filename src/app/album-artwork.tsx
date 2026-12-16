'use client';

import { useEffect, useState, ViewTransition } from 'react';
import { z } from 'zod';
import { albumIdSchema } from '../catalog/schemas';

type ArtworkState = {
    source: string;
    revision: number;
    url: string | null;
    error: 'invalid' | 'missing' | 'storage' | 'network' | null;
};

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
    const [artwork, setArtwork] = useState<ArtworkState | null>(null);
    const [attempt, setAttempt] = useState(0);
    const source = `/api/albums/${encodeURIComponent(id)}/artwork?${new URLSearchParams(
        {
            ...(edition ? { edition } : {}),
            ...(release ? { release } : {}),
        },
    )}`;
    const validId = albumIdSchema.safeParse(id).success;
    const validEdition =
        edition === undefined || editionSchema.safeParse(edition).success;
    const validRelease =
        release === undefined || albumIdSchema.safeParse(release).success;
    const identifiersValid = validId && validEdition && validRelease;

    useEffect(() => {
        const controller = new AbortController();
        if (!identifiersValid) return () => controller.abort();

        void (async () => {
            try {
                const response = await fetch(source, {
                    signal: controller.signal,
                });
                if (!response.ok) {
                    if (controller.signal.aborted) return;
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
                if (!controller.signal.aborted)
                    setArtwork({
                        source,
                        revision,
                        url: response.url,
                        error: null,
                    });
            } catch {
                if (!controller.signal.aborted)
                    setArtwork({
                        source,
                        revision,
                        url: null,
                        error: 'network',
                    });
            }
        })();
        return () => controller.abort();
    }, [attempt, id, identifiersValid, revision, source]);

    const result = !identifiersValid
        ? { source, revision, url: null, error: 'invalid' as const }
        : artwork?.source === source && artwork.revision === revision
          ? artwork
          : null;
    const artworkContent =
        result?.error === 'storage' ||
        result?.error === 'network' ||
        result?.error === 'invalid' ? (
            <div className='album-art-error' role='alert'>
                <span>
                    {result.error === 'invalid'
                        ? 'Invalid artwork identifier.'
                        : result.error === 'storage'
                          ? 'Artwork storage failed. Please retry.'
                          : 'Artwork could not be loaded. Please retry.'}
                </span>
                {result.error !== 'invalid' && (
                    <button
                        type='button'
                        className='button secondary-button'
                        aria-label='Retry artwork'
                        onClick={() => setAttempt((value) => value + 1)}
                    >
                        Retry
                    </button>
                )}
            </div>
        ) : result?.error === 'missing' ? (
            <span aria-hidden='true'>No artwork</span>
        ) : result?.url ? (
            // Blob URLs bypass Next's persistent image cache so refreshed artwork appears immediately.
            // oxlint-disable-next-line nextjs/no-img-element
            <img
                src={result.url}
                alt=''
                width={250}
                height={250}
                loading='lazy'
                referrerPolicy='no-referrer'
                onError={() =>
                    setArtwork({
                        source,
                        revision,
                        url: null,
                        error: 'network',
                    })
                }
            />
        ) : (
            <span aria-hidden='true'>Loading artwork...</span>
        );
    const artworkFrame = <div className='album-art'>{artworkContent}</div>;
    return transition ? (
        <ViewTransition name={`album-${id}`} share='auto' default='none'>
            {artworkFrame}
        </ViewTransition>
    ) : (
        artworkFrame
    );
}
