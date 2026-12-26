'use client';

import { useEffect, useState } from 'react';
import { z } from 'zod';
import { ArtistPortrait } from './artist-portrait';
import { Skeleton } from '@/components/atoms/skeleton';
import { imageCache, type CachedImage } from '@/lib/image-cache';

const creditSchema = z.object({
    credit: z.string().nullable(),
    license: z.string(),
    licenseUrl: z
        .url()
        .regex(/^https:\/\/creativecommons\.org\/(?:licenses|publicdomain)\//u)
        .nullable(),
    sourceUrl: z.url().startsWith('https://commons.wikimedia.org/wiki/File:'),
});

function portraitOf(entry: CachedImage | null) {
    return entry?.url && entry.credit
        ? { url: entry.url, credit: entry.credit }
        : null;
}

async function fetchPortrait(
    source: string,
    signal: AbortSignal,
): Promise<CachedImage | null> {
    const response = await fetch(source, { signal });
    if (!response.ok) return null;
    if (!(response.headers.get('content-type') ?? '').startsWith('image/'))
        return null;
    const credit = creditSchema.safeParse(
        JSON.parse(
            decodeURIComponent(
                response.headers.get('X-Artist-Image-Credit') ?? '',
            ),
        ),
    );
    if (!credit.success) return null;
    return {
        source,
        revision: 0,
        url: URL.createObjectURL(await response.blob()),
        error: null,
        credit: credit.data,
    };
}

export function ArtistImage({ id, name }: { id: string; name: string }) {
    const source = `/api/artists/${encodeURIComponent(id)}/image`;
    const key = `${source}\u0000portrait`;
    // Remember which Artist the image belongs to, so a previous Artist's image
    // is never shown while the next one loads. `null` is a missing image.
    const [loaded, setLoaded] = useState<{
        key: string;
        entry: CachedImage | null;
    } | null>(null);
    const cached = imageCache.get(key);
    const entry: CachedImage | null | undefined = cached?.url
        ? cached
        : loaded?.key === key
          ? loaded.entry
          : undefined;
    useEffect(() => {
        if (imageCache.get(key)) return;
        const controller = new AbortController();
        void fetchPortrait(source, controller.signal)
            .catch(() => null)
            .then((result) => {
                if (controller.signal.aborted) {
                    if (result?.url) URL.revokeObjectURL(result.url);
                    return;
                }
                setLoaded({
                    key,
                    entry: result ? imageCache.add(key, result) : null,
                });
            });
        return () => controller.abort();
    }, [key, source]);
    useEffect(() => {
        if (!entry?.url) return;
        imageCache.retain(key, entry);
        return () => imageCache.release(key, entry);
    }, [key, entry]);
    if (entry === undefined)
        return (
            <div className='artist-portrait-loading' aria-busy='true'>
                <p className='sr-only' role='status'>
                    Loading Artist image...
                </p>
                <Skeleton className='artist-portrait-skeleton' />
            </div>
        );
    return (
        <ArtistPortrait
            key={key}
            name={name}
            image={portraitOf(entry)}
            onError={() => {
                // A portrait that cannot be decoded is fetched again next time.
                if (entry) imageCache.forget(key, entry);
                setLoaded({ key, entry: null });
            }}
        />
    );
}
