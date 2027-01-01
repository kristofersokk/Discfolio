'use client';

import { Popover } from '@base-ui/react/popover';
import { ToggleGroup } from '@base-ui/react/toggle-group';
import { type KeyboardEvent, useRef, useState } from 'react';
import { focusAfterRetry } from '@/app/retry-focus';
import { Button } from '@/components/atoms/button';
import { ChoiceChip } from '@/components/atoms/choice-chip';
import { PopoverPanel } from '@/components/atoms/popover-panel';
import {
    releaseFilterValues,
    type ReleaseFilterKind,
} from '@/library/release-filters';
import type { CatalogRelease } from '@/library/schemas';
import { releaseDetailIcons } from './release-detail-icon';

export const releaseFilterTitles: Record<ReleaseFilterKind, string> = {
    packaging: 'Packaging',
    discs: 'Discs',
    tracks: 'Tracks',
    country: 'Country',
};

const searchTexts: Record<ReleaseFilterKind, { find: string; value: string }> =
    {
        packaging: { find: 'Find packaging', value: 'packaging' },
        discs: { find: 'Find a disc count', value: 'disc count' },
        tracks: { find: 'Find a track count', value: 'track count' },
        country: { find: 'Find a country', value: 'country' },
    };

/** A filter with more values than this has a search field and a wider list. */
const MOST_WITHOUT_SEARCH = 10;

type ReleaseFilterListProps = {
    kind: ReleaseFilterKind;
    /** All the Album's Releases, whatever the other filters leave. */
    releases: readonly CatalogRelease[];
    chosen: readonly string[];
    onChosenChange: (chosen: string[]) => void;
};

/**
 * The list of a filter, in the popover of its button: the values as chips with
 * their numbers of Releases. A choice applies at once; "Done" only closes it.
 */
export function ReleaseFilterList(props: ReleaseFilterListProps) {
    const { kind, releases, chosen } = props;
    const searches =
        releaseFilterValues(kind, releases, chosen).length >
        MOST_WITHOUT_SEARCH;
    return (
        <PopoverPanel
            data-slot='release-filter-list'
            className={`flex flex-col gap-3 ${searches ? 'w-108' : 'w-76'}`}
            margin={12}
            barMargin={8}
            onlyBelowOrAbove
            grows
        >
            <ListContent {...props} searches={searches} />
        </PopoverPanel>
    );
}

/**
 * Up and Down go to the previous and next chip, as the chips wrap into rows.
 * `ToggleGroup` itself does that for Left and Right, and notices the new focus.
 */
function moveUpOrDown(event: KeyboardEvent<HTMLElement>) {
    const { key, altKey, ctrlKey, metaKey, shiftKey, currentTarget } = event;
    const step = key === 'ArrowDown' ? 1 : key === 'ArrowUp' ? -1 : 0;
    if (!step || altKey || ctrlKey || metaKey || shiftKey) return;
    // Or the page or the list would scroll too.
    event.preventDefault();
    const chips = [...currentTarget.querySelectorAll('button')];
    const index = chips.findIndex((chip) => chip === document.activeElement);
    chips.at((index + step) % chips.length)?.focus();
}

/** Its own component, so that the search empties when the list closes. */
function ListContent({
    kind,
    releases,
    chosen,
    onChosenChange,
    searches,
}: ReleaseFilterListProps & { searches: boolean }) {
    const [query, setQuery] = useState('');
    const [leastHeight, setLeastHeight] = useState<number>();
    const valuesArea = useRef<HTMLDivElement>(null);
    const done = useRef<HTMLButtonElement>(null);
    const text = query.trim();
    const values = releaseFilterValues(kind, releases, chosen).filter(
        ({ label }) =>
            !searches || label.toLowerCase().includes(text.toLowerCase()),
    );
    const none = values.length === 0;

    /**
     * A list above its button stands on it, so its search field would move
     * with every letter that leaves fewer values. It keeps its height instead.
     */
    function keepHeight() {
        const area = valuesArea.current;
        if (area?.closest('[data-side]')?.matches('[data-side="top"]'))
            setLeastHeight((height) => height ?? area.offsetHeight);
    }

    return (
        <>
            <Popover.Title className='m-0 flex shrink-0 items-center gap-2'>
                {releaseDetailIcons[kind]}
                {releaseFilterTitles[kind]}
            </Popover.Title>
            {searches && (
                <input
                    type='search'
                    aria-label={searchTexts[kind].find}
                    placeholder={searchTexts[kind].find}
                    value={query}
                    onChange={(event) => {
                        keepHeight();
                        setQuery(event.currentTarget.value);
                    }}
                    // A phone zooms in on a field with text under 16px.
                    className='h-10 w-full shrink-0 rounded-full border border-input bg-background px-3 text-sm text-foreground placeholder:text-muted-foreground pointer-coarse:text-base'
                />
            )}
            <div
                ref={valuesArea}
                style={{ minHeight: leastHeight }}
                className={`flex flex-col ${none ? 'shrink-0' : 'min-h-10'}`}
            >
                <p
                    role='status'
                    className={
                        none
                            ? 'm-0 text-sm wrap-anywhere text-muted-foreground'
                            : 'sr-only'
                    }
                >
                    {none && `No ${searchTexts[kind].value} matches “${text}”.`}
                </p>
                {!none && (
                    <ToggleGroup
                        multiple
                        aria-label={releaseFilterTitles[kind]}
                        value={chosen}
                        onValueChange={onChosenChange}
                        onKeyDown={moveUpOrDown}
                        // The padding is room for the focus ring of a chip.
                        className='-m-1.5 flex max-h-68 min-h-0 flex-wrap content-start gap-2 overflow-y-auto p-1.5'
                    >
                        {values.map(({ label, count }) => (
                            <ChoiceChip
                                key={label}
                                steady
                                value={label}
                                aria-label={`${label}, ${count} ${count === 1 ? 'Release' : 'Releases'}`}
                            >
                                {label}
                                <span className='ml-1.5 text-xs opacity-75'>
                                    {count}
                                </span>
                            </ChoiceChip>
                        ))}
                    </ToggleGroup>
                )}
            </div>
            <div className='flex shrink-0 items-center justify-between'>
                {chosen.length > 0 && (
                    <Button
                        type='button'
                        variant='link'
                        className='px-0'
                        onClick={(event) => {
                            focusAfterRetry(event.currentTarget, done.current);
                            onChosenChange([]);
                        }}
                    >
                        Clear
                    </Button>
                )}
                <Popover.Close
                    ref={done}
                    render={<Button type='button' className='ml-auto' />}
                >
                    Done
                </Popover.Close>
            </div>
        </>
    );
}
