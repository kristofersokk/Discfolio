'use client';

import { useState } from 'react';

export function AlbumArtwork({ id }: { id: string }) {
    const [unavailable, setUnavailable] = useState(false);

    return (
        <div className='album-art' aria-hidden='true'>
            {unavailable ? (
                <span>No artwork</span>
            ) : (
                // Unsaved artwork must not pass through Next's persistent image cache.
                // oxlint-disable-next-line nextjs/no-img-element
                <img
                    src={`https://coverartarchive.org/release-group/${encodeURIComponent(id)}/front-250`}
                    alt=''
                    width={250}
                    height={250}
                    loading='lazy'
                    referrerPolicy='no-referrer'
                    onError={() => setUnavailable(true)}
                />
            )}
        </div>
    );
}
