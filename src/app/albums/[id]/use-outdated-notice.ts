import { useState } from 'react';
import { useToasts } from '@/app/toasts';
import { outdatedMessages, type OutdatedCode } from '@/library/store';
import type { Selections } from './selection-requests';

export const outdatedMessage = (code: OutdatedCode, currentShown: boolean) =>
    `${outdatedMessages[code]} ${
        currentShown
            ? 'Check the current ones and choose again.'
            : 'The current ones could not be loaded. Please retry.'
    }`;

export type OutdatedNotice = ReturnType<typeof useOutdatedNotice>;

/** Says above the Editions that a change was refused as the page was outdated. */
export function useOutdatedNotice({
    showCurrent,
    onEditionsOutdated,
}: {
    /** Loads and shows the current selections, or resolves to null. */
    showCurrent: () => Promise<Selections | null>;
    /** Called when the server says that the shown Editions are not current. */
    onEditionsOutdated: () => void;
}) {
    const notify = useToasts();
    const [message, setMessage] = useState('');
    return {
        message,
        clear: () => setMessage(''),
        /**
         * After a change outside the dialog was refused, shows the current
         * Editions with the reason above them, if they could be loaded.
         */
        async showWhatChanged(code: OutdatedCode) {
            onEditionsOutdated();
            const current = await showCurrent();
            const reason = outdatedMessage(code, current !== null);
            notify(reason, 'error');
            if (current) setMessage(reason);
            return { current, message: reason };
        },
    };
}
