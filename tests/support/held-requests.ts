/**
 * Holds the responses of routed requests until the test releases them, so a
 * test sees the page while it loads without timing anything.
 */
export function heldRequests() {
    const gates: (() => void)[] = [];
    let arrived = Promise.withResolvers<void>();
    return {
        /** Called in a route: resolves when the test releases the request. */
        hold: () =>
            new Promise<void>((resolve) => {
                gates.push(resolve);
                arrived.resolve();
                arrived = Promise.withResolvers<void>();
            }),
        /** Waits until a request is held. */
        async held(timeout = 10_000) {
            if (gates.length > 0) return;
            const late = Promise.withResolvers<void>();
            const timer = setTimeout(
                () => late.reject(new Error('No request was held')),
                timeout,
            );
            try {
                await Promise.race([arrived.promise, late.promise]);
            } finally {
                clearTimeout(timer);
            }
        },
        releaseNext: () => gates.shift()?.(),
        releaseAll: () => {
            for (const release of gates.splice(0)) release();
        },
    };
}
