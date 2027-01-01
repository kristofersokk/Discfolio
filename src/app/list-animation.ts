'use client';

import { useAutoAnimate } from '@formkit/auto-animate/react';
import { useCallback, useEffect, useRef, type RefCallback } from 'react';

export function useListAnimation<T extends Element>(): RefCallback<T> {
    return usePausableListAnimation<T>()[0];
}

/**
 * As `useListAnimation`, with a function that runs a change of the list without
 * animating it. The change must be made at once, as with `flushSync`.
 */
export function usePausableListAnimation<T extends Element>(): [
    RefCallback<T>,
    (change: () => void) => void,
] {
    const [listRef, setEnabled] = useAutoAnimate<T>({
        duration: 160,
        easing: 'ease-out',
    });
    const latestSetEnabled = useRef(setEnabled);
    useEffect(() => {
        latestSetEnabled.current = setEnabled;
    }, [setEnabled]);
    const withoutAnimation = useCallback((change: () => void) => {
        latestSetEnabled.current(false);
        try {
            change();
        } finally {
            // The animations start when the browser reports the change, which
            // is before the next frame.
            requestAnimationFrame(() => latestSetEnabled.current(true));
        }
    }, []);
    return [listRef, withoutAnimation];
}
