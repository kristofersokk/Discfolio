'use client';

import { Tabs } from '@base-ui/react/tabs';
import { useId, type ReactNode } from 'react';
import {
    formatLabels,
    ownedFormats,
    type OwnedFormat,
} from '@/library/schemas';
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

/**
 * The shared Format selector, built on tabs so the arrow, Home and End keys
 * move between choices. The segmented look is a compact track with a hidden
 * label; the pills look shows its label as a subsection heading above
 * borderless pills that wrap.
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
        >
            {formatFilterLabel(option)}
        </Tabs.Tab>
    ));
    const selector =
        look === 'segmented' ? (
            <Tabs.List
                className='segmented-tabs-list'
                aria-label={label}
                activateOnFocus
            >
                {tabs}
            </Tabs.List>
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

/** The content a FormatSelector filters; give it the selected value. */
export const FormatSelectorPanel = Tabs.Panel;
