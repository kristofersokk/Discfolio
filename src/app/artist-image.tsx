'use client';

import { useEffect, useState } from 'react';
import { ArtistPortrait } from './artist-portrait';
import type { VerifiedArtistImage } from '@/catalog/artist-image';
import { verifiedArtistImageSchema } from '@/catalog/artist-image-schema';

export function ArtistImage({ id, name }: { id: string; name: string }) {
    // Remember which Artist the image belongs to, so a previous Artist's image
    // is never shown while the next one loads.
    const [loaded, setLoaded] = useState<{
        id: string;
        image: VerifiedArtistImage | null;
    } | null>(null);
    const image = loaded?.id === id ? loaded.image : null;
    useEffect(() => {
        const controller = new AbortController();
        void fetch(`/api/artists/${encodeURIComponent(id)}/image`, {
            signal: controller.signal,
        })
            .then(async (response) => {
                if (!response.ok) return null;
                const result = verifiedArtistImageSchema.safeParse(
                    await response.json(),
                );
                return result.success ? result.data : null;
            })
            .then((result) => {
                if (!controller.signal.aborted)
                    setLoaded({ id, image: result });
            })
            .catch(() => {});
        return () => controller.abort();
    }, [id]);
    return <ArtistPortrait key={id} name={name} image={image} />;
}
