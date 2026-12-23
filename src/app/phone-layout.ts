'use client';

import { useSyncExternalStore } from 'react';

/*
 * The phone breakpoint lives only in the stylesheet: its `max-width: 30rem`
 * rule sets `--phone-layout: 1` on the root, and this reads it back, so the
 * CSS and the components always switch together.
 */

function subscribe(onChange: () => void) {
    // A resize or zoom is what moves the page across the breakpoint.
    window.addEventListener('resize', onChange);
    return () => window.removeEventListener('resize', onChange);
}

function phoneLayout() {
    return (
        getComputedStyle(document.documentElement)
            .getPropertyValue('--phone-layout')
            .trim() === '1'
    );
}

/** Whether the page has the phone layout. False while rendering on the server. */
export function usePhoneLayout() {
    return useSyncExternalStore(subscribe, phoneLayout, () => false);
}
