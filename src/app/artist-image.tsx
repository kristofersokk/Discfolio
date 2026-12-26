'use client';

import { useEffect, useState } from 'react';
import { z } from 'zod';
import { ArtistPortrait, type ArtistPortraitCredit } from './artist-portrait';
import { imageCache, type CachedImage } from '@/lib/image-cache';

const creditSchema = z.object({
    credit: z.string(),
    license: z.string(),
    licenseUrl: z.url().startsWith('https://creativecommons.org/licenses/'),
    sourceUrl: z.url().startsWith('https://commons.wikimedia.org/wiki/File:'),
});

type CachedPortrait = CachedImage & { credit: ArtistPortraitCredit | null };

function portraitOf(entry: CachedPortrait | undefined) {
    return entry?.url && entry.credit
        ? { url: entry.url, credit: entry.credit }
        : null;
}

export function ArtistImage({ id, name }: { id: string; name: string }) {
    const source = `/api/artists/${encodeURIComponent(id)}/image`;
    const key = `${source}\u0000portrait`;
    // Remember which Artist the image belongs to, so a previous Artist's image
    // is never shown while the next one loads.
    const [loaded, setLoaded] = useState<{
        key: string;
        entry: CachedPortrait | null;
    } | null>(null);
    const cached = imageCache.get(key) as CachedPortrait | undefined;
    const entry = cached ?? (loaded?.key === key ? loaded.entry : null);
    const image = portraitOf(entry ?? undefined);
    useEffect(() => {
        if (imageCache.get(key)) return;
        const controller = new AbortController();
        void (async () => {
            const response = await fetch(source, {
                signal: controller.signal,
            });
            if (!response.ok) return null;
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
            } satisfies CachedPortrait;
        })()
            .catch(() => null)
            .then((result) => {
                if (controller.signal.aborted) {
                    if (result?.url) URL.revokeObjectURL(result.url);
                    return;
                }
                if (result) imageCache.set(key, result);
                setLoaded({ key, entry: result });
            });
        return () => controller.abort();
    }, [key, source]);
    useEffect(() => {
        if (!entry?.url) return;
        imageCache.retain(key);
        return () => imageCache.release(key, entry);
    }, [key, entry]);
    return <ArtistPortrait key={key} name={name} image={image} />;
}
