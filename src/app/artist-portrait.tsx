'use client';

import { useState } from 'react';
import { MissingImage } from '@/components/atoms/missing-image';
import type { ImageCredit } from '@/lib/image-cache';

export type ArtistPortraitCredit = ImageCredit;

export function ArtistPortrait({
    name,
    image,
    onError,
}: {
    name: string;
    image: { url: string; credit: ArtistPortraitCredit } | null;
    /** Called when the image cannot be decoded. */
    onError?: () => void;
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
            <img
                src={image.url}
                alt={name}
                onError={() => {
                    setFailed(true);
                    onError?.();
                }}
            />
            <figcaption>
                {credit.credit !== null && <>{credit.credit} · </>}
                <a href={credit.sourceUrl}>Wikimedia Commons</a> ·{' '}
                {credit.licenseUrl === null ? (
                    credit.license
                ) : (
                    <a href={credit.licenseUrl}>{credit.license}</a>
                )}
            </figcaption>
        </figure>
    );
}
