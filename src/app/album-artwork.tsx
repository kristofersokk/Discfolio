'use client';

import { useEffect, useState } from 'react';

type SavedArtwork =
    | { source: string; url: string; error: null }
    | { source: string; url: null; error: 'missing' | 'storage' | 'network' };

export function AlbumArtwork({
    id,
    saved = false,
    edition,
    revision = 0,
}: {
    id: string;
    saved?: boolean;
    edition?: string | undefined;
    revision?: number;
}) {
    const [unavailableSource, setUnavailableSource] = useState('');
    const [savedArtwork, setSavedArtwork] = useState<SavedArtwork | null>(null);
    const source = saved
        ? `/api/albums/${encodeURIComponent(id)}/artwork?${new URLSearchParams({
              ...(edition ? { edition } : {}),
              v: String(revision),
          })}`
        : `https://coverartarchive.org/release-group/${encodeURIComponent(id)}/front-250`;

    useEffect(() => {
        if (!saved) return;
        const controller = new AbortController();
        let objectUrl: string | undefined;
        void (async () => {
            try {
                const response = await fetch(source, {
                    cache: 'no-store',
                    signal: controller.signal,
                });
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
    }, [saved, source]);

    const result = savedArtwork?.source === source ? savedArtwork : null;
    const imageSource = saved ? result?.url : source;
    const error = saved ? result?.error : null;
    return (
        <div className='album-art'>
            {error === 'storage' || error === 'network' ? (
                <span role='alert'>
                    {error === 'storage'
                        ? 'Artwork storage failed. Please retry.'
                        : 'Artwork could not be loaded. Please retry.'}
                </span>
            ) : error === 'missing' || unavailableSource === source ? (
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
                    onError={() => setUnavailableSource(source)}
                />
            )}
        </div>
    );
}
