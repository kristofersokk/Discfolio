import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils';

/**
 * A pulsing block in the surface's muted colour that stands in for content
 * while it loads. The caller sizes it to the content's final layout. It is
 * hidden from assistive technology: the loading region announces itself.
 */
function Skeleton({ className, ...props }: ComponentProps<'span'>) {
    return (
        <span
            data-slot='skeleton'
            aria-hidden='true'
            className={cn('skeleton', className)}
            {...props}
        />
    );
}

export { Skeleton };
