'use client';

import { useState } from 'react';
import { FilterField, SortField } from '@/components/molecules/browse-field';

const sortOptions = [
    { value: 'title', label: 'Album title' },
    { value: 'artist', label: 'Artist' },
] as const;

/** The fields hold their values in state, which the gallery page cannot. */
export function FilterRowExample({ initialValue }: { initialValue: string }) {
    const [filter, setFilter] = useState(initialValue);
    const [sort, setSort] = useState<'title' | 'artist'>('title');
    return (
        <div className='grid max-w-2xl grid-cols-2 gap-3'>
            <FilterField
                label='Filter Library'
                placeholder='Album, artist, or edition'
                value={filter}
                onValueChange={setFilter}
            />
            <SortField
                options={sortOptions}
                value={sort}
                onValueChange={setSort}
            />
        </div>
    );
}
