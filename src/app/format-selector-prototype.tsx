'use client';

// PROTOTYPE (throwaway): three looks for the Library and Wishlist format
// filter, all reusing the Releases-list selector behaviour (base-ui tabs,
// single choice of All, the known Formats and an optional Unknown).

import { Tabs } from '@base-ui/react/tabs';
import type { ReactNode } from 'react';

export type PrototypeLook = 'a' | 'b' | 'c';

export function readPrototypeLook(value: string | null): PrototypeLook | null {
    return value === 'a' || value === 'b' || value === 'c' ? value : null;
}

export function PrototypeFormatSelector<Value extends string>({
    look,
    options,
    value,
    onValueChange,
    label,
}: {
    look: PrototypeLook;
    options: { value: Value; label: string }[];
    value: Value;
    onValueChange: (value: Value) => void;
    label: string;
}) {
    return (
        <Tabs.Root
            className={`proto-format proto-format-${look}`}
            value={value}
            onValueChange={(next) => {
                const selected = options.find(
                    (option) => option.value === next,
                );
                if (selected) onValueChange(selected.value);
            }}
        >
            <Tabs.List
                className={
                    look === 'a'
                        ? 'segmented-tabs-list'
                        : `proto-format-list-${look}`
                }
                aria-label={label}
                activateOnFocus
            >
                {options.map((option) => (
                    <Tabs.Tab
                        className={
                            look === 'a'
                                ? 'segmented-tabs-tab'
                                : `proto-format-tab-${look}`
                        }
                        key={option.value}
                        value={option.value}
                    >
                        {option.label}
                    </Tabs.Tab>
                ))}
            </Tabs.List>
        </Tabs.Root>
    );
}

export function PrototypeControls({
    look,
    selector,
    fields,
}: {
    look: PrototypeLook;
    selector: ReactNode;
    fields: ReactNode;
}) {
    return (
        <div
            className={`collection-browse-controls proto-controls proto-controls-${look}`}
            data-proto-filter
        >
            {look === 'b' ? (
                selector
            ) : (
                <div className='proto-format-group'>
                    <p className='proto-format-heading' aria-hidden>
                        Format
                    </p>
                    {selector}
                </div>
            )}
            {fields}
        </div>
    );
}
