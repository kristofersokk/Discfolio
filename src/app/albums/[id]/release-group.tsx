'use client';

import { useId, type ReactNode } from 'react';
import { formatLabels } from '@/library/schemas';
import type { ReleaseGroup } from '@/library/release-groups';

/** The name of the group of Releases that are not in an Edition yet. */
export const ungroupedReleasesName = 'Not in an Edition yet';

/**
 * One Edition's Releases under a sticky header that names the Edition, its
 * track count, Formats and number of shown Releases. The header's button
 * collapses and expands the group.
 */
export function ReleaseGroupSection({
    group,
    expanded,
    onExpandedChange,
    children,
}: {
    group: ReleaseGroup;
    expanded: boolean;
    onExpandedChange: (expanded: boolean) => void;
    children: ReactNode;
}) {
    const id = useId();
    const headingId = `${id}-heading`;
    const detailsId = `${id}-details`;
    const listId = `${id}-releases`;
    const name = group.edition?.name ?? ungroupedReleasesName;
    const formats = group.edition?.formats ?? [];
    const count = group.releases.length;
    return (
        <section className='release-group' aria-labelledby={headingId}>
            <div className='release-group-header'>
                <h3 className='release-group-heading' id={headingId}>
                    <button
                        type='button'
                        className='release-group-toggle'
                        aria-expanded={expanded}
                        aria-controls={listId}
                        aria-describedby={detailsId}
                        onClick={() => onExpandedChange(!expanded)}
                    >
                        <svg
                            aria-hidden='true'
                            className='release-group-chevron'
                            fill='none'
                            stroke='currentColor'
                            strokeLinecap='round'
                            strokeLinejoin='round'
                            strokeWidth='2'
                            viewBox='0 0 24 24'
                        >
                            <path d='m6 9 6 6 6-6' />
                        </svg>
                        {name}
                    </button>
                </h3>
                <div className='release-group-details' id={detailsId}>
                    {group.trackCount !== null && (
                        <span className='muted'>
                            {group.trackCount}{' '}
                            {group.trackCount === 1 ? 'track' : 'tracks'}
                        </span>
                    )}
                    {formats.length > 0 && (
                        <ul
                            className='release-group-formats'
                            aria-label='Formats'
                        >
                            {formats.map((format) => (
                                <li key={format}>{formatLabels[format]}</li>
                            ))}
                        </ul>
                    )}
                    <span className='release-group-count muted'>
                        {count} {count === 1 ? 'Release' : 'Releases'}
                    </span>
                </div>
            </div>
            <div
                className='release-group-items'
                id={listId}
                role='list'
                aria-label={`${name} Releases`}
                hidden={!expanded}
            >
                {children}
            </div>
        </section>
    );
}
