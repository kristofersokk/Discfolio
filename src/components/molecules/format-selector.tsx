'use client';

import { Tabs } from '@base-ui/react/tabs';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import {
    formatLabels,
    ownedFormats,
    type OwnedFormat,
} from '@/library/schemas';
import { Skeleton } from '@/components/atoms/skeleton';
import { cn } from '@/lib/utils';

/** A single-choice Format filter: every Format, one known Format, or Unknown. */
export type FormatFilter = 'all' | OwnedFormat | 'unknown';

/** All, the known Formats and, when something has an unknown Format, Unknown. */
export function formatFilterOptions(includeUnknown: boolean): FormatFilter[] {
    return [
        'all',
        ...ownedFormats,
        ...(includeUnknown ? ['unknown' as const] : []),
    ];
}

function formatFilterLabel(value: FormatFilter) {
    return value === 'all'
        ? 'All'
        : value === 'unknown'
          ? 'Unknown'
          : formatLabels[value];
}

/** The chevron's path and the scroll direction for each side of the track. */
const scrollSides = [
    { side: 'before', path: 'm15 6-6 6 6 6', direction: -1 },
    { side: 'after', path: 'm9 6 6 6-6 6', direction: 1 },
] as const;

/**
 * The segmented look's track, which scrolls sideways where the tabs do not
 * fit. There it fades out, with a chevron, on each side that has more tabs.
 * The chevrons scroll for a mouse, as the track has no scrollbar; the
 * arrow, Home and End keys reach every tab without them, so they are hidden
 * from the keyboard and assistive technology.
 */
function SegmentedTabsList({
    label,
    value,
    children,
}: {
    label: string;
    value: FormatFilter;
    children: ReactNode;
}) {
    const list = useRef<HTMLDivElement>(null);
    const [more, setMore] = useState({ before: false, after: false });
    function measure() {
        const track = list.current;
        if (!track) return;
        // A browser may stop within a pixel of the end at some zoom levels.
        const before = track.scrollLeft > 1;
        const after =
            track.scrollWidth - track.clientWidth - track.scrollLeft > 1;
        setMore((current) =>
            current.before === before && current.after === after
                ? current
                : { before, after },
        );
    }
    useEffect(() => {
        const track = list.current;
        if (!track) return;
        // The tabs are observed too: a new font or Format changes their width
        // but not the track's.
        const observer = new ResizeObserver(measure);
        for (const element of [track, ...track.children])
            observer.observe(element);
        return () => observer.disconnect();
    }, [children]);
    // The focus scrolls a tab into view before it is selected. Selected, it is
    // bold and so wider, which can put its edge back under a fade.
    useEffect(() => {
        const tab = document.activeElement;
        if (tab?.role === 'tab' && list.current?.contains(tab))
            tab.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }, [value]);
    return (
        <div className='segmented-tabs-frame' data-slot='segmented-tabs-frame'>
            <Tabs.List
                ref={list}
                className='segmented-tabs-list'
                aria-label={label}
                activateOnFocus
                onScroll={measure}
            >
                {children}
            </Tabs.List>
            {scrollSides.map(({ side, path, direction }) => (
                <button
                    key={side}
                    type='button'
                    tabIndex={-1}
                    aria-hidden='true'
                    className='segmented-tabs-scroll'
                    data-slot='segmented-tabs-scroll'
                    data-side={side}
                    data-shown={more[side]}
                    // Keeps the focus where it is: a hidden control must not
                    // take it.
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => {
                        const track = list.current;
                        track?.scrollBy({
                            left: direction * track.clientWidth * 0.75,
                            // Not a CSS rule for the whole track: the focus
                            // moving to a tab would then stop the scroll that
                            // brings the tab into view.
                            behavior: matchMedia(
                                '(prefers-reduced-motion: reduce)',
                            ).matches
                                ? 'auto'
                                : 'smooth',
                        });
                    }}
                >
                    <svg
                        fill='none'
                        stroke='currentColor'
                        strokeLinecap='round'
                        strokeLinejoin='round'
                        strokeWidth='2.5'
                        viewBox='0 0 24 24'
                    >
                        <path d={path} />
                    </svg>
                </button>
            ))}
        </div>
    );
}

/**
 * The shared Format selector, built on tabs so the arrow, Home and End keys
 * move between choices. The segmented look is a compact track with a hidden
 * label, which scrolls sideways where it does not fit; the pills look shows its
 * label as a subsection heading above borderless pills that wrap.
 *
 * The children render function places the selector, so the content it filters
 * can sit in a FormatSelectorPanel elsewhere inside the same tabs.
 */
export function FormatSelector({
    options,
    value,
    onValueChange,
    label,
    look,
    className,
    children = (selector) => selector,
}: {
    options: readonly FormatFilter[];
    value: FormatFilter;
    onValueChange: (value: FormatFilter) => void;
    label: string;
    look: 'segmented' | 'pills';
    className?: string;
    children?: (selector: ReactNode) => ReactNode;
}) {
    const labelId = useId();
    const tabs = options.map((option) => (
        <Tabs.Tab
            className={
                look === 'segmented' ? 'segmented-tabs-tab' : 'format-pill'
            }
            key={option}
            value={option}
            // A tab cut off at the track's edge comes into view when chosen.
            onClick={
                look === 'segmented'
                    ? (event) =>
                          event.currentTarget.scrollIntoView({
                              block: 'nearest',
                              inline: 'nearest',
                          })
                    : undefined
            }
        >
            {formatFilterLabel(option)}
        </Tabs.Tab>
    ));
    const selector =
        look === 'segmented' ? (
            <SegmentedTabsList label={label} value={value}>
                {tabs}
            </SegmentedTabsList>
        ) : (
            <div className='format-pills-group'>
                <span className='format-pills-label' id={labelId}>
                    {label}
                </span>
                <Tabs.List
                    className='format-pills'
                    aria-labelledby={labelId}
                    activateOnFocus
                >
                    {tabs}
                </Tabs.List>
            </div>
        );
    return (
        <Tabs.Root
            className={cn(look === 'segmented' && 'segmented-tabs', className)}
            value={value}
            onValueChange={(next) => {
                const selected = options.find((option) => option === next);
                if (selected !== undefined) onValueChange(selected);
            }}
        >
            {children(selector)}
        </Tabs.Root>
    );
}

/**
 * The pills look while the list it filters loads. The pills hold their labels
 * unseen, so they have the real pills' widths and wrap where those do.
 */
export function FormatPillsSkeleton({
    options,
    value,
}: {
    options: readonly FormatFilter[];
    value: FormatFilter;
}) {
    return (
        <div className='format-pills-group' aria-hidden='true'>
            <span className='flex h-[1lh] items-center'>
                <Skeleton className='h-[0.9em] w-14' />
            </span>
            <div className='format-pills'>
                {options.map((option) => (
                    <Skeleton
                        key={option}
                        className='format-pill format-pill-skeleton'
                        data-selected={option === value}
                    >
                        {formatFilterLabel(option)}
                    </Skeleton>
                ))}
            </div>
        </div>
    );
}

/** The content a FormatSelector filters; give it the selected value. */
export const FormatSelectorPanel = Tabs.Panel;
