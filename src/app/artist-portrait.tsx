'use client';

import type { ImageCredit } from '@/lib/image-cache';

export type ArtistPortraitCredit = ImageCredit;

export function ArtistPortrait({
    name,
    image,
    onError,
}: {
    name: string;
    image: { url: string; credit: ArtistPortraitCredit };
    /** Called when the image cannot be decoded. */
    onError?: () => void;
}) {
    const { credit } = image;
    return (
        <figure className='artist-portrait'>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={image.url} alt={name} onError={onError} />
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
