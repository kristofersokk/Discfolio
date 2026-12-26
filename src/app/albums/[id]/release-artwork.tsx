'use client';

import Image from 'next/image';
import { useEffect, useState } from 'react';
import { Skeleton } from '@/components/atoms/skeleton';
import { Button } from '@/components/atoms/button';

type ArtworkState =
    | { status: 'loading' }
    | { status: 'missing' }
    | { status: 'failed' }
    | { status: 'ready'; source: string };

export function ReleaseArtwork({
    releaseId,
    title,
}: {
    releaseId: string;
    title: string;
}) {
    const [attempt, setAttempt] = useState(0);
    const [artwork, setArtwork] = useState<ArtworkState>({ status: 'loading' });

    useEffect(() => {
        const controller = new AbortController();
        let objectUrl: string | null = null;
        void (async () => {
            try {
                const response = await fetch(
                    `/api/releases/${encodeURIComponent(releaseId)}/artwork`,
                    { cache: 'no-store', signal: controller.signal },
                );
                if (response.status === 404) {
                    setArtwork({ status: 'missing' });
                    return;
                }
                if (!response.ok) throw new Error('Artwork request failed.');
                const contentType = response.headers.get('content-type') ?? '';
                if (!contentType.startsWith('image/'))
                    throw new Error('Artwork response was not an image.');
                objectUrl = URL.createObjectURL(await response.blob());
                setArtwork({ status: 'ready', source: objectUrl });
            } catch {
                if (!controller.signal.aborted)
                    setArtwork({ status: 'failed' });
            }
        })();
        return () => {
            controller.abort();
            if (objectUrl) URL.revokeObjectURL(objectUrl);
        };
    }, [attempt, releaseId]);

    if (artwork.status === 'ready')
        return (
            <Image
                src={artwork.source}
                alt={`${title} Release front cover`}
                width={250}
                height={250}
                loading='lazy'
                unoptimized
                onError={() => setArtwork({ status: 'failed' })}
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
                        setArtwork({ status: 'loading' });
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
