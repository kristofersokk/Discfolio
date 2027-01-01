'use client';

import { Popover } from '@base-ui/react/popover';
import { type ComponentProps, type ReactNode, useState } from 'react';
import { cn } from '@/lib/utils';

/**
 * The room that the page keeps at the bottom of the window for the phone's
 * navigation bar (see `globals.css`), which a popover must not open into.
 */
function bottomBarHeight(): number {
    const room = getComputedStyle(document.documentElement).scrollPaddingBottom;
    return Number.parseFloat(room) || 0;
}

type PanelProps = {
    className?: string;
    children: ReactNode;
    /** The least distance from the edges of the window, in pixels. */
    margin?: number;
    /** The distance from the room of the phone's navigation bar, in pixels. */
    barMargin?: number;
    /** The panel also grows a little as it opens, and shrinks as it closes. */
    grows?: boolean;
    sideOffset?: number;
    /** Never beside the trigger, where there is too little room below and above. */
    onlyBelowOrAbove?: boolean;
    'data-slot'?: string;
} & Pick<ComponentProps<typeof Popover.Popup>, 'aria-busy'>;

/**
 * The bordered panel of a popover below its trigger, or above it where there is
 * no room below. It goes inside a Base UI `Popover.Root`, stays inside the
 * window and off the phone's navigation bar, and scrolls where it is too high.
 */
export function PopoverPanel(props: PanelProps) {
    return (
        <Popover.Portal>
            <OpenPanel {...props} />
        </Popover.Portal>
    );
}

/** Rendered only while the popover is open, so it measures at each opening. */
function OpenPanel({
    className,
    margin = 8,
    barMargin = 0,
    grows = false,
    sideOffset = 8,
    onlyBelowOrAbove = false,
    ...popup
}: PanelProps) {
    const [bar] = useState(bottomBarHeight);
    return (
        <Popover.Positioner
            className='z-30'
            side='bottom'
            align='start'
            sideOffset={sideOffset}
            collisionAvoidance={
                onlyBelowOrAbove ? { fallbackAxisSide: 'none' } : undefined
            }
            collisionPadding={{
                top: margin,
                right: margin,
                bottom: Math.max(margin, bar && bar + barMargin),
                left: margin,
            }}
        >
            <Popover.Popup
                className={cn(
                    'max-h-(--available-height) max-w-(--available-width) overflow-y-auto rounded-lg border border-border bg-surface p-4 text-foreground shadow-[0_0.6rem_1.75rem_rgb(0_0_0/35%)] motion-safe:duration-150 data-ending-style:opacity-0 data-starting-style:opacity-0',
                    grows
                        ? 'origin-(--transform-origin) motion-safe:transition-[opacity,scale] motion-safe:data-ending-style:scale-95 motion-safe:data-starting-style:scale-95'
                        : 'motion-safe:transition-opacity',
                    className,
                )}
                {...popup}
            />
        </Popover.Positioner>
    );
}
