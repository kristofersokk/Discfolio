'use client';

import { useCallback, useLayoutEffect, useRef } from 'react';
import type { ReactNode } from 'react';
import { Button } from '@/components/atoms/button';

/**
 * A "Load more" button under a list of results. When it goes away with the
 * focus, after the last page or a failure, `focusAfter` says what gets it, so
 * that the keyboard goes on from there. Someone who has moved on keeps their
 * place.
 */
export function LoadMoreButton({
    shown,
    pending,
    disabled,
    count,
    focusAfter,
    onPress,
    children,
}: {
    shown: boolean;
    pending: boolean;
    disabled: boolean;
    /** How many results there are. */
    count: number;
    /**
     * Finds it by the index of the first result added since the button got
     * the focus or was pressed.
     */
    focusAfter: (firstNew: number) => HTMLElement | null | undefined;
    onPress: () => void;
    children: ReactNode;
}) {
    const countBefore = useRef(count);
    const keepCount = () => {
        countBefore.current = count;
    };
    const lostFocus = useRef<{ visible: boolean } | null>(null);
    // React calls the cleanup before it removes the button, which still has
    // the focus then.
    const watchFocus = useCallback(
        (button: HTMLButtonElement) => () => {
            lostFocus.current =
                button === document.activeElement
                    ? { visible: button.matches(':focus-visible') }
                    : null;
        },
        [],
    );
    useLayoutEffect(() => {
        const lost = lostFocus.current;
        lostFocus.current = null;
        if (!lost || shown) return;
        // Scrolls only for the keyboard, which needs to see where the focus is.
        focusAfter(countBefore.current)?.focus({
            preventScroll: !lost.visible,
        });
    });
    if (!shown) return null;
    return (
        <Button
            ref={watchFocus}
            variant='outline'
            wrap
            type='button'
            pending={pending}
            disabled={disabled}
            // A page that turns out stale refreshes right after it has loaded.
            focusableWhenDisabled
            // The results can change without a press, by a refresh.
            onFocus={keepCount}
            onClick={() => {
                keepCount();
                onPress();
            }}
        >
            {children}
        </Button>
    );
}
