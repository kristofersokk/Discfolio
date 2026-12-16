'use client';

import { useEffect, useState, ViewTransition } from 'react';

type SavedArtwork =
    | { source: string; url: string; error: null }
    | { source: string; url: null; error: 'missing' | 'storage' | 'network' };

export function AlbumArtwork({
    id,
    saved = false,
    edition,
    release,
    revision = 0,
    transition = false,
}: {
    id: string;
    saved?: boolean;
    edition?: string | undefined;
    release?: string | undefined;
    revision?: number;
    transition?: boolean;
}) {
    const [unavailable, setUnavailable] = useState<{
        source: string;
        image: string;
    } | null>(null);
    const [savedArtwork, setSavedArtwork] = useState<SavedArtwork | null>(null);
    const albumSource = `https://coverartarchive.org/release-group/${encodeURIComponent(id)}/front-250`;
    const source = saved
        ? `/api/albums/${encodeURIComponent(id)}/artwork?${new URLSearchParams({
              ...(edition ? { edition } : {}),
              v: String(revision),
          })}`
        : release
          ? `https://coverartarchive.org/release/${encodeURIComponent(release)}/front-250`
          : albumSource;

    useEffect(() => {
        if (!saved) return;
        const controller = new AbortController();
        let objectUrl: string | undefined;
        void (async () => {
            try {
                let response: Response;
                let usedFallback = false;
                try {
                    response = await fetch(source, {
                        cache: 'no-store',
                        signal: controller.signal,
                    });
                } catch (error) {
                    if (!edition || controller.signal.aborted) throw error;
                    usedFallback = true;
                    response = await fetch(
                        `/api/albums/${encodeURIComponent(id)}/artwork?v=${revision}`,
                        {
                            cache: 'no-store',
                            signal: controller.signal,
                        },
                    );
                }
                if (!response.ok && edition && !usedFallback) {
                    response = await fetch(
                        `/api/albums/${encodeURIComponent(id)}/artwork?v=${revision}`,
                        {
                            cache: 'no-store',
                            signal: controller.signal,
                        },
                    );
                }
                if (!response.ok) {
                    if (!controller.signal.aborted)
                        setSavedArtwork({
                            source,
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
                const image = await response.blob();
                if (controller.signal.aborted) return;
                objectUrl = URL.createObjectURL(image);
                setSavedArtwork({ source, url: objectUrl, error: null });
            } catch {
                if (!controller.signal.aborted)
                    setSavedArtwork({ source, url: null, error: 'network' });
            }
        })();
        return () => {
            controller.abort();
            if (objectUrl) URL.revokeObjectURL(objectUrl);
        };
    }, [saved, source, edition, id, revision]);

    const result = savedArtwork?.source === source ? savedArtwork : null;
    const unavailableImage =
        unavailable?.source === source ? unavailable.image : null;
    const imageSource = saved
        ? result?.url
        : release && unavailableImage
          ? albumSource
          : source;
    const error = saved ? result?.error : null;
    const artwork = (
        <div className='album-art'>
            {error === 'storage' || error === 'network' ? (
                <span role='alert'>
                    {error === 'storage'
                        ? 'Artwork storage failed. Please retry.'
                        : 'Artwork could not be loaded. Please retry.'}
                </span>
            ) : error === 'missing' || unavailableImage === imageSource ? (
                <span aria-hidden='true'>No artwork</span>
            ) : !imageSource ? (
                <span aria-hidden='true'>Loading artwork...</span>
            ) : (
                // Unsaved artwork must not pass through Next's persistent image cache.
                // oxlint-disable-next-line nextjs/no-img-element
                <img
                    src={imageSource}
                    alt=''
                    width={250}
                    height={250}
                    loading='lazy'
                    referrerPolicy='no-referrer'
                    onError={() =>
                        setUnavailable({ source, image: imageSource })
                    }
                />
            )}
        </div>
    );
    return transition ? (
        <ViewTransition name={`album-${id}`} share='auto' default='none'>
            {artwork}
        </ViewTransition>
    ) : (
        artwork
    );
}
