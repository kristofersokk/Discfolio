'use client';

import { useEffect, useState } from 'react';
import { z } from 'zod';
import { ArtistPortrait } from './artist-portrait';
import type { VerifiedArtistImage } from '../catalog/artist-image';

const imageSchema = z.object({
    contentType: z.enum(['image/png', 'image/jpeg', 'image/gif', 'image/webp']),
    data: z.base64().max(7_000_000),
    credit: z.string().min(1).max(1000),
    license: z.string().min(1).max(100),
    licenseUrl: z.url().startsWith('https://creativecommons.org/licenses/'),
    sourceUrl: z.url().startsWith('https://commons.wikimedia.org/wiki/File:'),
});

export function ArtistImage({ id, name }: { id: string; name: string }) {
    const [image, setImage] = useState<VerifiedArtistImage | null>(null);
    useEffect(() => {
        const controller = new AbortController();
        setImage(null);
        void fetch(`/api/artists/${encodeURIComponent(id)}/image`, {
            signal: controller.signal,
        })
            .then(async (response) => {
                if (!response.ok) return null;
                const result = imageSchema.safeParse(await response.json());
                return result.success ? result.data : null;
            })
            .then((result) => {
                if (!controller.signal.aborted) setImage(result);
            })
            .catch(() => {});
        return () => controller.abort();
    }, [id]);
    return <ArtistPortrait key={id} name={name} image={image} />;
}
