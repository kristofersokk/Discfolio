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
import { readableMessage } from '@/app/readable-error';
import type { ReactNode } from 'react';

type ToastKind = 'success' | 'error';
/** What a toast offers to do next. */
type ToastOffer = {
    /** What the offer is about, above its button. */
    details: ReactNode;
    /** The button's label. */
    action: string;
    /** Does it, and resolves to why that failed, or to null. */
    run: () => Promise<string | null>;
};
type Toast = {
    id: number;
    kind: ToastKind;
    message: string;
    offer: ToastOffer | undefined;
};
/** What keeps a toast shown: the focus, the pointer, or its running offer. */
type ToastHold = 'focus' | 'pointer' | 'offer';
type ToastTimer = {
    timeout: number | null;
    remaining: number;
    startedAt: number;
    holds: Set<ToastHold>;
};
/** Shows a toast, and returns what takes it away again. */
type Notify = (
    message: string,
    kind?: ToastKind,
    offer?: ToastOffer,
) => () => void;

/** How long a toast with an offer stays, as there is more to read and decide. */
const offerDuration = 12_000;

/**
 * Shows `fallback` in a toast, and returns what to show beside the failed part:
 * the reason if it is readable, and otherwise `fallback` too.
 */
export function notifyError(
    notify: Notify,
    error: unknown,
    fallback: string,
): string {
    notify(fallback, 'error');
    return readableMessage(error, fallback);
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
    const region = useRef<HTMLDivElement>(null);
    // What had the focus before it came to the toasts.
    const cameFrom = useRef<HTMLElement | null>(null);
    // Gives the focus away once a toast that had it is gone.
    const giveFocus = useRef<(() => void) | null>(null);
    const dismiss = useCallback((id: number, stayInToasts = true) => {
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
        const nextDismiss = stayInToasts
            ? Array.from(
                  document.querySelectorAll<HTMLButtonElement>(
                      '[data-toast-dismiss]',
                  ),
              ).find((button) => button.dataset.toastId !== String(id))
            : undefined;
        const originalFocus = previousFocus.current.get(id);
        previousFocus.current.delete(id);
        if (restoreFocus)
            giveFocus.current = () => {
                const origin = cameFrom.current;
                if (nextDismiss?.isConnected) {
                    nextDismiss.focus();
                    // Moving on to another toast does not change it.
                    cameFrom.current = origin;
                } else
                    [origin, originalFocus]
                        .find(
                            (element) =>
                                element?.checkVisibility() &&
                                // It goes with a popup that is closing.
                                !element.closest('[data-ending-style]'),
                        )
                        ?.focus();
            };
        setToasts((current) => current.filter((toast) => toast.id !== id));
    }, []);
    // With the toast gone, what its offer disabled can have the focus again.
    useEffect(() => {
        giveFocus.current?.();
        giveFocus.current = null;
    }, [toasts]);
    const schedule = useCallback(
        (id: number, remaining: number) => {
            const timer: ToastTimer = {
                timeout: null,
                remaining,
                startedAt: Date.now(),
                holds: new Set(),
            };
            timer.timeout = window.setTimeout(() => dismiss(id), remaining);
            timers.current.set(id, timer);
        },
        [dismiss],
    );
    const hold = useCallback((id: number, reason: ToastHold) => {
        const timer = timers.current.get(id);
        timer?.holds.add(reason);
        if (!timer || timer.timeout === null) return;
        window.clearTimeout(timer.timeout);
        timer.remaining = Math.max(
            0,
            timer.remaining - (Date.now() - timer.startedAt),
        );
        timer.timeout = null;
    }, []);
    const release = useCallback(
        (id: number, reason: ToastHold) => {
            const timer = timers.current.get(id);
            timer?.holds.delete(reason);
            if (!timer || timer.holds.size || timer.timeout !== null) return;
            timer.startedAt = Date.now();
            timer.timeout = window.setTimeout(
                () => dismiss(id),
                timer.remaining,
            );
        },
        [dismiss],
    );
    const notify = useCallback<Notify>(
        (message, kind = 'success', offer) => {
            const key = `${kind}:${message}`;
            // Each offer is its own, even with the same message.
            const previous = offer ? undefined : latestByKey.current.get(key);
            const duration = offer
                ? offerDuration
                : kind === 'error'
                  ? 10000
                  : 6000;
            if (previous !== undefined) {
                const timer = timers.current.get(previous);
                if (timer?.timeout === null) {
                    timer.remaining = duration;
                    timer.startedAt = Date.now();
                    return () => dismiss(previous);
                }
                if (timer?.timeout !== null && timer?.timeout !== undefined)
                    window.clearTimeout(timer.timeout);
                schedule(previous, duration);
                return () => dismiss(previous);
            }

            const id = ++nextId.current;
            if (!offer) {
                keys.current.set(id, key);
                latestByKey.current.set(key, id);
            }
            previousFocus.current.set(
                id,
                document.activeElement instanceof HTMLElement
                    ? document.activeElement
                    : null,
            );
            setToasts((current) => [{ id, kind, message, offer }, ...current]);
            schedule(id, duration);
            return () => dismiss(id);
        },
        [dismiss, schedule],
    );

    /**
     * Runs a toast's offer. The toast goes once it is done, and the focus goes
     * back to where it was before, not to another toast. If it fails, the
     * toast shows why and stays for its whole time again.
     */
    async function accept(id: number, { run }: ToastOffer) {
        hold(id, 'offer');
        const failure = await run();
        const timer = timers.current.get(id);
        if (failure === null) dismiss(id, false);
        else if (!timer) notify(failure, 'error');
        else {
            timer.remaining = offerDuration;
            release(id, 'offer');
        }
        return failure;
    }

    // F6 goes to the newest offer, or else to the newest toast, and back: the
    // toasts come last in the tab order, and go before Tab could reach them.
    useEffect(() => {
        if (!toasts.length) return;
        function onKeyDown(event: KeyboardEvent) {
            const { altKey, ctrlKey, metaKey, shiftKey } = event;
            if (event.key !== 'F6' || altKey || ctrlKey || metaKey || shiftKey)
                return;
            // A modal dialog hides the toasts.
            if (region.current?.closest('[aria-hidden="true"], [inert]'))
                return;
            const target = region.current?.contains(document.activeElement)
                ? cameFrom.current
                : (region.current?.querySelector<HTMLElement>(
                      '[data-toast-action]',
                  ) ??
                  region.current?.querySelector<HTMLElement>(
                      '[data-toast-dismiss]',
                  ));
            if (!target) return;
            event.preventDefault();
            target.focus();
        }
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [toasts.length]);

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
            <div
                ref={region}
                className='toast-region'
                role='region'
                aria-label='Updates'
                onFocus={({ currentTarget, relatedTarget }) => {
                    if (!currentTarget.contains(relatedTarget))
                        cameFrom.current =
                            relatedTarget instanceof HTMLElement
                                ? relatedTarget
                                : null;
                }}
            >
                {toasts.map((toast) => (
                    <div
                        key={toast.id}
                        className={`toast toast-${toast.kind}${toast.offer ? ' toast-offer' : ''}`}
                        data-toast-kind={toast.kind}
                        data-toast-id={toast.id}
                        role={toast.kind === 'error' ? 'alert' : 'status'}
                        aria-atomic='true'
                        onPointerEnter={() => {
                            if (toast.offer) hold(toast.id, 'pointer');
                        }}
                        onPointerLeave={() => release(toast.id, 'pointer')}
                        onFocus={() => hold(toast.id, 'focus')}
                        onBlur={() => release(toast.id, 'focus')}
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
                            variant='filled'
                            size='sm'
                            className='pointer-events-auto flex-none'
                            aria-label='Dismiss notification'
                            data-toast-dismiss
                            data-toast-id={toast.id}
                            onClick={() => dismiss(toast.id)}
                        >
                            Dismiss
                        </Button>
                        {toast.offer && (
                            <Offer
                                offer={toast.offer}
                                onAccept={(offer) => accept(toast.id, offer)}
                            />
                        )}
                    </div>
                ))}
            </div>
        </ToastContext.Provider>
    );
}

/** The offer's details and button, below the message of its toast. */
function Offer({
    offer,
    onAccept,
}: {
    offer: ToastOffer;
    onAccept: (offer: ToastOffer) => Promise<string | null>;
}) {
    const [pending, setPending] = useState(false);
    const [error, setError] = useState<string | null>(null);
    return (
        <div className='basis-full border-t border-border pt-3 text-sm'>
            {offer.details}
            {error && (
                <p role='alert' className='m-0 mt-2 flex items-start gap-2'>
                    <ErrorMark />
                    {error}
                </p>
            )}
            <p className='sr-only'>
                On a keyboard, press F6 to go to the button.
            </p>
            <Button
                type='button'
                variant='wishlist'
                size='sm'
                className='pointer-events-auto mt-2'
                aria-keyshortcuts='F6'
                data-toast-action
                pending={pending}
                focusableWhenDisabled
                onClick={async () => {
                    setPending(true);
                    setError(null);
                    setError(await onAccept(offer));
                    setPending(false);
                }}
            >
                {offer.action}
            </Button>
        </div>
    );
}
