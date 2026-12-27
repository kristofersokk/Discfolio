'use client';

import { useId, type ReactNode } from 'react';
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
                    className={controlClassName}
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

export { FilterField, SortField };
