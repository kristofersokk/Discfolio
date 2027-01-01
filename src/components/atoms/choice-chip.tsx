'use client';

import { Toggle } from '@base-ui/react/toggle';
import type { ComponentProps, ReactNode } from 'react';
import { cn } from '@/lib/utils';

/**
 * A chip that can be chosen with others; a chosen one starts with a tick. The
 * tick makes the chip wider, or with `steady` it takes the place of a part of
 * the chip's padding, so that choosing one moves no other chip.
 */
export function ChoiceChip({
    steady = false,
    className,
    children,
    ...props
}: {
    steady?: boolean;
    className?: string;
    children: ReactNode;
} & Omit<ComponentProps<typeof Toggle>, 'className' | 'render'>) {
    return (
        <Toggle
            className={cn(
                'format-pill',
                steady && 'format-pill-steady',
                className,
            )}
            {...props}
            render={(toggle, { pressed }) => (
                <button {...toggle}>
                    {pressed && (
                        <span
                            aria-hidden='true'
                            className={steady ? 'absolute left-1.5' : undefined}
                        >
                            {steady ? '✓' : '✓ '}
                        </span>
                    )}
                    {children}
                </button>
            )}
        />
    );
}
