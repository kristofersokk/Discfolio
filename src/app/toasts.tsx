'use client';

import {
    createContext,
    useCallback,
    useContext,
    useEffect,
    useRef,
    useState,
} from 'react';
import { ErrorMark } from '@/components/atoms/error-mark';
import { Button } from '@/components/atoms/button';
import type { ReactNode } from 'react';

type ToastKind = 'success' | 'error';
type Toast = { id: number; kind: ToastKind; message: string };
type ToastTimer = {
    timeout: number | null;
    remaining: number;
    startedAt: number;
};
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
    const timers = useRef(new Map<number, ToastTimer>());
    const keys = useRef(new Map<number, string>());
    const latestByKey = useRef(new Map<string, number>());
    const previousFocus = useRef(new Map<number, HTMLElement | null>());
    const dismiss = useCallback((id: number) => {
        const timer = timers.current.get(id);
        if (timer?.timeout !== null && timer?.timeout !== undefined)
            window.clearTimeout(timer.timeout);
        timers.current.delete(id);
        const key = keys.current.get(id);
        keys.current.delete(id);
        if (key && latestByKey.current.get(key) === id)
            latestByKey.current.delete(key);
        const toast = document.querySelector<HTMLElement>(
            `[data-toast-id="${id}"]`,
        );
        const restoreFocus = toast?.contains(document.activeElement) ?? false;
        const nextDismiss = Array.from(
            document.querySelectorAll<HTMLButtonElement>(
                '[data-toast-dismiss]',
            ),
        ).find((button) => button.dataset.toastId !== String(id));
        const originalFocus = previousFocus.current.get(id);
        previousFocus.current.delete(id);
        setToasts((current) => current.filter((toast) => toast.id !== id));
        if (restoreFocus)
            window.requestAnimationFrame(() => {
                if (nextDismiss?.isConnected) nextDismiss.focus();
                else if (originalFocus?.isConnected) originalFocus.focus();
            });
    }, []);
    const schedule = useCallback(
        (id: number, remaining: number) => {
            const timer: ToastTimer = {
                timeout: null,
                remaining,
                startedAt: Date.now(),
            };
            timer.timeout = window.setTimeout(() => dismiss(id), remaining);
            timers.current.set(id, timer);
        },
        [dismiss],
    );
    const pause = useCallback((id: number) => {
        const timer = timers.current.get(id);
        if (!timer || timer.timeout === null) return;
        window.clearTimeout(timer.timeout);
        timer.remaining = Math.max(
            0,
            timer.remaining - (Date.now() - timer.startedAt),
        );
        timer.timeout = null;
    }, []);
    const resume = useCallback(
        (id: number) => {
            const timer = timers.current.get(id);
            if (!timer || timer.timeout !== null) return;
            timer.startedAt = Date.now();
            timer.timeout = window.setTimeout(
                () => dismiss(id),
                timer.remaining,
            );
        },
        [dismiss],
    );
    const notify = useCallback<Notify>(
        (message, kind = 'success') => {
            const key = `${kind}:${message}`;
            const previous = latestByKey.current.get(key);
            const duration = kind === 'error' ? 10000 : 6000;
            if (previous !== undefined) {
                const timer = timers.current.get(previous);
                if (timer?.timeout === null) {
                    timer.remaining = duration;
                    timer.startedAt = Date.now();
                    return;
                }
                if (timer?.timeout !== null && timer?.timeout !== undefined)
                    window.clearTimeout(timer.timeout);
                schedule(previous, duration);
                return;
            }

            const id = ++nextId.current;
            keys.current.set(id, key);
            latestByKey.current.set(key, id);
            previousFocus.current.set(
                id,
                document.activeElement instanceof HTMLElement
                    ? document.activeElement
                    : null,
            );
            setToasts((current) => [{ id, kind, message }, ...current]);
            schedule(id, duration);
        },
        [schedule],
    );

    useEffect(
        () => () => {
            for (const timer of timers.current.values())
                if (timer.timeout !== null) window.clearTimeout(timer.timeout);
            timers.current.clear();
            keys.current.clear();
            latestByKey.current.clear();
            previousFocus.current.clear();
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
                        data-toast-id={toast.id}
                        role={toast.kind === 'error' ? 'alert' : 'status'}
                        aria-atomic='true'
                    >
                        {toast.kind === 'error' && <ErrorMark />}
                        <span className='flex-1'>
                            <strong>
                                {toast.kind === 'error' ? 'Error: ' : 'Done: '}
                            </strong>
                            {toast.message}
                        </span>
                        <Button
                            type='button'
                            variant='outline'
                            size='sm'
                            className='pointer-events-auto flex-none'
                            aria-label='Dismiss notification'
                            data-toast-dismiss
                            data-toast-id={toast.id}
                            onFocus={() => pause(toast.id)}
                            onBlur={() => resume(toast.id)}
                            onClick={() => dismiss(toast.id)}
                        >
                            Dismiss
                        </Button>
                    </div>
                ))}
            </div>
        </ToastContext.Provider>
    );
}
