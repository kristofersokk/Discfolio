'use client';

import { Popover } from '@base-ui/react/popover';
import { useState } from 'react';
import { Button } from '@/components/atoms/button';
import {
    hasChosenValues,
    releaseFilterKinds,
    releasesDiffer,
    type ReleaseFilterKind,
    type ReleaseFilters,
} from '@/library/release-filters';
import type { CatalogRelease } from '@/library/schemas';
import { ReleaseFilterList, releaseFilterTitles } from './release-filter-list';

/**
 * The filters of the Releases list in one bar, each a button that opens its
 * values. A filter appears when the Releases differ in its detail, and stays
 * while it is used or more Releases load; without any there is no bar.
 *
 * Its width does not depend on what is chosen, so a choice never moves it to
 * another row: a number takes the place of the chevron, or on a phone stands on
 * the button's corner, and "Clear" is always there.
 */
export function ReleaseFilterBar({
    releases,
    loading,
    filters,
    onFiltersChange,
}: {
    /** All the Album's Releases that have loaded. */
    releases: readonly CatalogRelease[];
    loading: boolean;
    filters: ReleaseFilters;
    onFiltersChange: (filters: ReleaseFilters) => void;
}) {
    const [kept, setKept] = useState<readonly ReleaseFilterKind[]>([]);
    const shown = releaseFilterKinds.filter(
        (kind) =>
            releasesDiffer(kind, releases) ||
            filters[kind]?.length ||
            (loading && kept.includes(kind)),
    );
    if (shown.join() !== kept.join()) setKept(shown);
    if (shown.length === 0) return null;

    return (
        <div
            role='group'
            aria-label='Release filters'
            data-slot='release-filter-bar'
            // The line breaks only where enlarged text leaves no room for it.
            className='flex w-max max-w-full flex-wrap items-center gap-0.5 rounded-[0.65rem] border border-border bg-surface p-[0.2rem] max-[30rem]:w-full max-[30rem]:justify-between'
        >
            {shown.map((kind) => (
                <ReleaseFilter
                    key={kind}
                    kind={kind}
                    releases={releases}
                    chosen={filters[kind] ?? []}
                    onChosenChange={(chosen) =>
                        onFiltersChange({ ...filters, [kind]: chosen })
                    }
                />
            ))}
            <Button
                type='button'
                variant='link'
                aria-label='Clear filters'
                disabled={!hasChosenValues(filters)}
                focusableWhenDisabled
                className='border-0 px-2 font-normal focus-visible:-outline-offset-2! max-[24rem]:px-1.5 min-[48rem]:max-[50rem]:px-1.5'
                onClick={() => onFiltersChange({})}
            >
                Clear
            </Button>
        </div>
    );
}

function ReleaseFilter({
    kind,
    releases,
    chosen,
    onChosenChange,
}: {
    kind: ReleaseFilterKind;
    releases: readonly CatalogRelease[];
    chosen: readonly string[];
    onChosenChange: (chosen: string[]) => void;
}) {
    const title = releaseFilterTitles[kind];
    return (
        <Popover.Root>
            <Popover.Trigger
                render={
                    <Button
                        type='button'
                        variant='ghost'
                        aria-label={
                            chosen.length
                                ? `${title}, ${chosen.length} chosen`
                                : title
                        }
                        className={`relative h-9.5 gap-1 border-0 px-2 font-normal focus-visible:-outline-offset-2! data-popup-open:bg-border max-[24rem]:px-1.5 min-[48rem]:max-[50rem]:gap-0.5 min-[48rem]:max-[50rem]:px-1.5 ${chosen.length ? 'bg-tertiary/15' : ''}`}
                    />
                }
            >
                {title}
                {chosen.length ? (
                    <span
                        data-slot='release-filter-count'
                        className='grid size-5 place-items-center rounded-full bg-tertiary text-xs text-tertiary-foreground max-[30rem]:absolute max-[30rem]:-top-1.5 max-[30rem]:-right-1'
                    >
                        {/* Two digits are all that fit. */}
                        {Math.min(chosen.length, 99)}
                    </span>
                ) : (
                    <span className='grid size-5 place-items-center max-[30rem]:hidden'>
                        <svg
                            aria-hidden='true'
                            fill='none'
                            stroke='currentColor'
                            strokeLinecap='round'
                            strokeLinejoin='round'
                            strokeWidth='2'
                            viewBox='0 0 24 24'
                        >
                            <path d='m6 9 6 6 6-6' />
                        </svg>
                    </span>
                )}
            </Popover.Trigger>
            <ReleaseFilterList
                kind={kind}
                releases={releases}
                chosen={chosen}
                onChosenChange={onChosenChange}
            />
        </Popover.Root>
    );
}
