'use client';

import type { ComponentProps } from 'react';
import { FailedCover } from '@/components/molecules/failed-cover';

const sizes = [48, 64, 100, 184];

/** Takes the press of the Retry, which the gallery page cannot. */
export function FailedCoverExample({
    variant,
    label,
}: Pick<ComponentProps<typeof FailedCover>, 'variant' | 'label'>) {
    return sizes.map((size) => (
        <div key={size} className='release-artwork' style={{ width: size }}>
            <FailedCover
                className='release-artwork-error'
                title={`${size} px`}
                message='Artwork could not be loaded.'
                label={label}
                variant={variant}
                onRetry={() => {}}
            />
        </div>
    ));
}
