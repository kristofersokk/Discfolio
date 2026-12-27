'use client';

import { useState } from 'react';
import {
    FormatSelector,
    formatFilterOptions,
    type FormatFilter,
} from '@/components/molecules/format-selector';

const options = formatFilterOptions(true);

/** The selector holds its value in state, which the gallery page cannot. */
export function FormatSelectorExample({
    look,
}: {
    look: 'segmented' | 'pills';
}) {
    const [value, setValue] = useState<FormatFilter>('all');
    return (
        <FormatSelector
            options={options}
            value={value}
            onValueChange={setValue}
            label='Formats'
            look={look}
        />
    );
}
