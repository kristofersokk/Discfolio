'use client';

import { useSyncExternalStore } from 'react';

/** The phone breakpoint of the stylesheet's `max-width: 30rem` rules. */
const phoneQuery = '(max-width: 30rem)';

function subscribe(onChange: () => void) {
    const query = window.matchMedia(phoneQuery);
    query.addEventListener('change', onChange);
    return () => query.removeEventListener('change', onChange);
}

/** Whether the page has the phone layout. False while rendering on the server. */
export function usePhoneLayout() {
    return useSyncExternalStore(
        subscribe,
        () => window.matchMedia(phoneQuery).matches,
        () => false,
    );
}
