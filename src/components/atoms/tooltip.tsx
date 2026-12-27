'use client';

import { Tooltip as TooltipPrimitive } from '@base-ui/react/tooltip';
import type { ReactElement, ReactNode } from 'react';
import { cn } from '@/lib/utils';

/** Tooltips inside one provider open at once after the first has opened. */
function TooltipProvider({ children }: { children: ReactNode }) {
    return (
        <TooltipPrimitive.Provider delay={150}>
            {children}
        </TooltipPrimitive.Provider>
    );
}

/**
 * A pill beside its child, shown on hover and keyboard focus. It repeats for
 * the eye what the child already tells assistive technology, so the child
 * needs an accessible name of its own. The child must pass on its props and
 * ref. While `disabled` it never opens; `opensWhen` is asked each time it is
 * about to open. `wraps` breaks a long content into lines.
 */
function Tooltip({
    content,
    side = 'top',
    sideOffset = 10,
    disabled = false,
    opensWhen,
    wraps = false,
    children,
}: {
    content: ReactNode;
    side?: 'top' | 'right' | 'bottom' | 'left';
    /** The distance from the child in pixels. */
    sideOffset?: number;
    disabled?: boolean;
    opensWhen?: () => boolean;
    wraps?: boolean;
    children: ReactElement;
}) {
    return (
        <TooltipPrimitive.Root
            disabled={disabled}
            onOpenChange={(open, details) => {
                if (open && opensWhen && !opensWhen()) details.cancel();
            }}
        >
            <TooltipPrimitive.Trigger render={children} />
            <TooltipPrimitive.Portal>
                <TooltipPrimitive.Positioner
                    side={side}
                    sideOffset={sideOffset}
                    className='z-40'
                >
                    <TooltipPrimitive.Popup
                        data-slot='tooltip'
                        aria-hidden='true'
                        className={cn(
                            'flex items-baseline gap-2 border border-input bg-surface px-[0.85rem] py-[0.4rem] text-sm text-foreground motion-safe:transition-opacity motion-safe:duration-150 data-ending-style:opacity-0 data-starting-style:opacity-0',
                            wraps
                                ? 'max-w-60 rounded-2xl wrap-anywhere'
                                : 'rounded-full whitespace-nowrap',
                        )}
                    >
                        <TooltipPrimitive.Arrow
                            className={cn(
                                // A turned square whose two outer edges
                                // continue the pill's border.
                                'size-[0.55rem] rotate-45 border-input bg-surface',
                                'data-[side=right]:left-[-0.33rem] data-[side=right]:border-b data-[side=right]:border-l',
                                'data-[side=left]:right-[-0.33rem] data-[side=left]:border-t data-[side=left]:border-r',
                                'data-[side=top]:bottom-[-0.33rem] data-[side=top]:border-r data-[side=top]:border-b',
                                'data-[side=bottom]:top-[-0.33rem] data-[side=bottom]:border-t data-[side=bottom]:border-l',
                            )}
                        />
                        {content}
                    </TooltipPrimitive.Popup>
                </TooltipPrimitive.Positioner>
            </TooltipPrimitive.Portal>
        </TooltipPrimitive.Root>
    );
}

export { Tooltip, TooltipProvider };
