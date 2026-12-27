'use client';

import { useEffect, useId, useRef, type ReactNode } from 'react';
import { Button } from '@/components/atoms/button';
import { formatLabels } from '@/library/schemas';
import type { ReleaseGroup } from '@/library/release-groups';

/** The name of the group of Releases that are not in an Edition yet. */
export const ungroupedReleasesName = 'Not in an Edition yet';

/**
 * One Edition's Releases under a sticky header that names the Edition, its
 * track count, Formats and number of shown Releases. The header's button
 * collapses and expands the group. On phones the number of Releases sits at the
 * right of the name's line, and the other details are on a line below.
 *
 * The section keeps `--release-group-header-height` at the header's measured
 * height, so focused Releases scroll clear of it however it wraps or zooms.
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
    const section = useRef<HTMLElement>(null);
    const header = useRef<HTMLDivElement>(null);
    useEffect(() => {
        const measured = header.current;
        if (!measured) return;
        const observer = new ResizeObserver(() =>
            section.current?.style.setProperty(
                '--release-group-header-height',
                `${measured.getBoundingClientRect().height}px`,
            ),
        );
        observer.observe(measured);
        return () => observer.disconnect();
    }, []);
    return (
        <section
            ref={section}
            className='release-group'
            aria-labelledby={headingId}
        >
            <div ref={header} className='release-group-header'>
                <h3 className='release-group-heading' id={headingId}>
                    <Button
                        type='button'
                        variant='ghost'
                        size='inherit'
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
                    </Button>
                </h3>
                <div className='release-group-details' id={detailsId}>
                    {(group.trackCount !== null || formats.length > 0) && (
                        <div
                            className='release-group-facts'
                            data-slot='release-group-facts'
                        >
                            {group.trackCount !== null && (
                                <span className='muted'>
                                    {group.trackCount}{' '}
                                    {group.trackCount === 1
                                        ? 'track'
                                        : 'tracks'}
                                </span>
                            )}
                            {formats.length > 0 && (
                                <ul
                                    className='release-group-formats'
                                    aria-label='Formats'
                                >
                                    {formats.map((format) => (
                                        <li key={format}>
                                            {formatLabels[format]}
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </div>
                    )}
                    <span
                        className='release-group-count muted'
                        data-slot='release-count'
                    >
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
