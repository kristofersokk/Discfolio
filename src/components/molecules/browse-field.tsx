'use client';

import { useId, type ReactNode } from 'react';
import { Skeleton } from '@/components/atoms/skeleton';
import { cn } from '@/lib/utils';

const controlClassName =
    'h-11 w-full min-w-0 rounded-[0.4rem] border border-input bg-surface px-[0.8rem] text-foreground';

/** The label above its control, the same for every field of a filter row. */
function BrowseField({
    label,
    className,
    children,
}: {
    label: string;
    className?: string | undefined;
    children: (id: string) => ReactNode;
}) {
    const id = useId();
    return (
        <div className={cn('grid min-w-0 content-start gap-1.5', className)}>
            <label htmlFor={id} className='font-semibold'>
                {label}
            </label>
            {children(id)}
        </div>
    );
}

/**
 * Filters the list below it while the reader types. The label names the list,
 * and the placeholder says what the text is looked for in.
 */
function FilterField({
    label,
    placeholder,
    value,
    onValueChange,
    maxLength,
    className,
}: {
    label: string;
    placeholder: string;
    value: string;
    onValueChange: (value: string) => void;
    maxLength?: number;
    className?: string;
}) {
    return (
        <BrowseField label={label} className={className}>
            {(id) => (
                <input
                    id={id}
                    type='search'
                    className={cn(
                        controlClassName,
                        'placeholder:text-muted-foreground/85',
                    )}
                    placeholder={placeholder}
                    value={value}
                    maxLength={maxLength}
                    onChange={(event) =>
                        onValueChange(event.currentTarget.value)
                    }
                />
            )}
        </BrowseField>
    );
}

/** The sort select that sits beside a FilterField, on one baseline with it. */
function SortField<Value extends string>({
    options,
    value,
    onValueChange,
    className,
}: {
    options: readonly { value: Value; label: string }[];
    value: Value;
    onValueChange: (value: Value) => void;
    className?: string;
}) {
    return (
        <BrowseField label='Sort by' className={className}>
            {(id) => (
                <select
                    id={id}
                    // A browser sets a select's text 4px further in than an
                    // input's, so the padding is that much smaller.
                    className={cn(controlClassName, 'pl-[calc(0.8rem-4px)]')}
                    value={value}
                    onChange={(event) => {
                        const chosen = options.find(
                            (option) =>
                                option.value === event.currentTarget.value,
                        );
                        if (chosen) onValueChange(chosen.value);
                    }}
                >
                    {options.map((option) => (
                        <option key={option.value} value={option.value}>
                            {option.label}
                        </option>
                    ))}
                </select>
            )}
        </BrowseField>
    );
}

/** The space of a FilterField or SortField while the list it is for loads. */
function BrowseFieldSkeleton() {
    return (
        <div className='grid min-w-0 content-start gap-1.5' aria-hidden='true'>
            <span className='flex h-[1lh] items-center'>
                <Skeleton className='h-[0.9em] w-24 max-w-full' />
            </span>
            <Skeleton className='h-11 w-full' />
        </div>
    );
}

export { BrowseFieldSkeleton, FilterField, SortField };
