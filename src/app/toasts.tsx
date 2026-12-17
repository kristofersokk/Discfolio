'use client';

import {
    createContext,
    useCallback,
    useContext,
    useEffect,
    useRef,
    useState,
} from 'react';
import type { ReactNode } from 'react';

type ToastKind = 'success' | 'error';
type Toast = { id: number; kind: ToastKind; message: string };
type Notify = (message: string, kind?: ToastKind) => void;

export function notifyError(
    notify: Notify,
    error: unknown,
    fallback: string,
): string {
    const message = error instanceof Error ? error.message : fallback;
    notify(fallback, 'error');
    return message;
}

const ToastContext = createContext<Notify | null>(null);

export function useToasts(): Notify {
    const notify = useContext(ToastContext);
    if (!notify) throw new Error('useToasts requires ToastProvider.');
    return notify;
}

export function ToastProvider({ children }: { children: ReactNode }) {
    const [toasts, setToasts] = useState<Toast[]>([]);
    const nextId = useRef(0);
    const timers = useRef(new Map<number, number>());
    const keys = useRef(new Map<number, string>());
    const latestByKey = useRef(new Map<string, number>());
    const dismiss = useCallback((id: number) => {
        const timer = timers.current.get(id);
        if (timer !== undefined) window.clearTimeout(timer);
        timers.current.delete(id);
        const key = keys.current.get(id);
        keys.current.delete(id);
        if (key && latestByKey.current.get(key) === id)
            latestByKey.current.delete(key);
        setToasts((current) => current.filter((toast) => toast.id !== id));
    }, []);
    const notify = useCallback<Notify>(
        (message, kind = 'success') => {
            const key = `${kind}:${message}`;
            const previous = latestByKey.current.get(key);
            if (previous !== undefined) dismiss(previous);

            const id = ++nextId.current;
            keys.current.set(id, key);
            latestByKey.current.set(key, id);
            setToasts((current) => [
                ...current.filter((toast) => toast.id !== previous),
                { id, kind, message },
            ]);
            timers.current.set(
                id,
                window.setTimeout(
                    () => dismiss(id),
                    kind === 'error' ? 10000 : 6000,
                ),
            );
        },
        [dismiss],
    );

    useEffect(
        () => () => {
            for (const timer of timers.current.values())
                window.clearTimeout(timer);
            timers.current.clear();
            keys.current.clear();
            latestByKey.current.clear();
        },
        [],
    );

    return (
        <ToastContext.Provider value={notify}>
            {children}
            <div className='toast-region' role='region' aria-label='Updates'>
                {toasts.map((toast) => (
                    <div
                        key={toast.id}
                        className={`toast toast-${toast.kind}`}
                        data-toast-kind={toast.kind}
                        role={toast.kind === 'error' ? 'alert' : 'status'}
                        aria-atomic='true'
                    >
                        <span>
                            <strong>
                                {toast.kind === 'error' ? 'Error: ' : 'Done: '}
                            </strong>
                            {toast.message}
                        </span>
                        <button
                            type='button'
                            className='toast-dismiss'
                            aria-label='Dismiss notification'
                            onClick={() => dismiss(toast.id)}
                        >
                            Dismiss
                        </button>
                    </div>
                ))}
            </div>
        </ToastContext.Provider>
    );
}
