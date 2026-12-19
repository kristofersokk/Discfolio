'use client';

import { useState } from 'react';
import type { VerifiedArtistImage } from '../catalog/artist-image';

export function ArtistPortrait({
    name,
    image,
}: {
    name: string;
    image: VerifiedArtistImage | null;
}) {
    const [failed, setFailed] = useState(false);
    if (!image || failed)
        return (
            <div className='artist-portrait-placeholder'>
                No verified artist image available
            </div>
        );
    return (
        <figure className='artist-portrait'>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
                src={`data:${image.contentType};base64,${image.data}`}
                alt={name}
                onError={() => setFailed(true)}
            />
            <figcaption>
                {image.credit} ·{' '}
                <a href={image.sourceUrl}>Wikimedia Commons</a> ·{' '}
                <a href={image.licenseUrl}>{image.license}</a>
            </figcaption>
        </figure>
    );
}
