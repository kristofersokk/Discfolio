'use client';

import { useAutoAnimate } from '@formkit/auto-animate/react';
import type { RefCallback } from 'react';

export function useListAnimation<T extends Element>(): RefCallback<T> {
    const [listRef] = useAutoAnimate<T>({
        duration: 160,
        easing: 'ease-out',
    });
    return listRef;
}
