import type { ReactNode } from 'react';
import type { ReleaseFilterKind } from '@/library/release-filters';
import type { ReleaseDetailChip } from '@/library/release-presentation';

/** The frame of an icon that stands for a detail of a Release. */
export function ReleaseDetailIcon({ children }: { children: ReactNode }) {
    return (
        <svg
            aria-hidden='true'
            data-slot='release-detail-icon'
            className='size-3.5 shrink-0'
            fill='none'
            stroke='currentColor'
            strokeLinecap='round'
            strokeLinejoin='round'
            strokeWidth='2'
            viewBox='0 0 24 24'
        >
            {children}
        </svg>
    );
}

/** The icon of each detail, the same on a Release's chips and its filter. */
export const releaseDetailIcons: Record<
    ReleaseDetailChip['kind'] | ReleaseFilterKind,
    ReactNode
> = {
    discs: (
        <ReleaseDetailIcon>
            <circle cx='12' cy='12' r='9' />
            <circle cx='12' cy='12' r='2' />
        </ReleaseDetailIcon>
    ),
    format: (
        <ReleaseDetailIcon>
            <path d='M12 3 3 8l9 5 9-5-9-5Z' />
            <path d='m3 13 9 5 9-5' />
        </ReleaseDetailIcon>
    ),
    tracks: (
        <ReleaseDetailIcon>
            <path d='M9 18V5l11-2v13' />
            <circle cx='6' cy='18' r='3' />
            <circle cx='17' cy='16' r='3' />
        </ReleaseDetailIcon>
    ),
    packaging: (
        <ReleaseDetailIcon>
            <path d='M3 7.5 12 3l9 4.5v9L12 21l-9-4.5v-9Z' />
            <path d='m3 7.5 9 4.5 9-4.5M12 12v9' />
        </ReleaseDetailIcon>
    ),
    classification: (
        <ReleaseDetailIcon>
            <path d='M3 12V3h9l9 9-9 9-9-9Z' />
            <circle cx='7.5' cy='7.5' r='1' />
        </ReleaseDetailIcon>
    ),
    country: (
        <ReleaseDetailIcon>
            <circle cx='12' cy='12' r='9' />
            <path d='M3 12h18M12 3c5 5 5 13 0 18M12 3c-5 5-5 13 0 18' />
        </ReleaseDetailIcon>
    ),
};
