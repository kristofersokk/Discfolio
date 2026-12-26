'use client';

import { useState } from 'react';
import { MissingImage } from '@/components/atoms/missing-image';

export type ArtistPortraitCredit = {
    credit: string;
    license: string;
    licenseUrl: string;
    sourceUrl: string;
};

export function ArtistPortrait({
    name,
    image,
}: {
    name: string;
    image: { url: string; credit: ArtistPortraitCredit } | null;
}) {
    const [failed, setFailed] = useState(false);
    if (!image || failed)
        return (
            <MissingImage
                kind='artist'
                className='artist-portrait-placeholder'
            />
        );
    const { credit } = image;
    return (
        <figure className='artist-portrait'>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={image.url} alt={name} onError={() => setFailed(true)} />
            <figcaption>
                {credit.credit} ·{' '}
                <a href={credit.sourceUrl}>Wikimedia Commons</a> ·{' '}
                <a href={credit.licenseUrl}>{credit.license}</a>
            </figcaption>
        </figure>
    );
}
