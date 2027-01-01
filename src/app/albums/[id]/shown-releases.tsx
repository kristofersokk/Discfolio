'use client';

import { useState } from 'react';
import { Button } from '@/components/atoms/button';
import type { FormatFilter } from '@/components/molecules/format-selector';
import {
    hasChosenValues,
    type ReleaseFilters,
} from '@/library/release-filters';
import { formatLabels } from '@/library/schemas';

/** Says what hid every Release: the filters, or only the Format tab. */
function noReleasesMessage(format: FormatFilter, filters: ReleaseFilters) {
    if (hasChosenValues(filters))
        return { text: 'No Releases match these filters.', clearable: true };
    const text =
        format === 'all'
            ? 'No Releases.'
            : format === 'unknown'
              ? 'No Releases with an unknown Format.'
              : `No ${formatLabels[format]} Releases.`;
    return { text, clearable: false };
}

/** Stands in for the Releases when the Format tab or the filters hid them all. */
export function NoReleasesShown({
    format,
    filters,
    onClear,
}: {
    format: FormatFilter;
    filters: ReleaseFilters;
    /** Clears the filters, which takes the pressed button away. */
    onClear: (pressed: HTMLElement) => void;
}) {
    const { text, clearable } = noReleasesMessage(format, filters);
    return (
        <div data-slot='no-releases-shown'>
            {/* `ShownReleasesStatus` announces it. */}
            <p className='muted'>{text}</p>
            {clearable && (
                <Button
                    type='button'
                    variant='outline'
                    className='mt-3'
                    onClick={(event) => onClear(event.currentTarget)}
                >
                    Clear filters
                </Button>
            )}
        </div>
    );
}

/**
 * Announces how many Releases are shown after each change of the Format tab or
 * the filters, also when the number stays the same. It is silent before.
 */
export function ShownReleasesStatus({
    count,
    format,
    filters,
}: {
    count: number;
    format: FormatFilter;
    filters: ReleaseFilters;
}) {
    const [last, setLast] = useState({ format, filters, changes: 0 });
    if (last.format !== format || last.filters !== filters)
        setLast({ format, filters, changes: last.changes + 1 });
    return (
        <p className='sr-only' role='status' data-slot='shown-releases-status'>
            {last.changes > 0 && (
                // A new element, which is announced with the same text too.
                <span key={last.changes}>
                    {count === 0
                        ? noReleasesMessage(format, filters).text
                        : `${count} ${count === 1 ? 'Release' : 'Releases'} shown.`}
                </span>
            )}
        </p>
    );
}
