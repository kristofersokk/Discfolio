import { useCallback, useRef } from 'react';

/**
 * Gives the function that runs a change, or loads the selections, once the
 * changes before it are saved and shown: answers that overlap could show the
 * older selections last. The control that started a change shows at once that it
 * is pending. The function stays the same one, so an effect can depend on it.
 */
export function useChangeQueue() {
    // Settles once the last change is saved and shown.
    const lastChange = useRef<Promise<unknown>>(Promise.resolve());
    return useCallback(<T>(change: () => Promise<T>): Promise<T> => {
        const turn = lastChange.current.then(change);
        lastChange.current = turn.catch(() => {});
        return turn;
    }, []);
}
