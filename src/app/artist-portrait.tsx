'use client';

import { useState } from 'react';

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
            <div className='artist-portrait-placeholder'>
                No verified artist image available
            </div>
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
