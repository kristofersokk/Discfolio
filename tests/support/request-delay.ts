import type { Page } from 'playwright';

/**
 * How many milliseconds the page waits between an event and the request that
 * follows it. Both times come from the page's own clock, so a busy machine
 * cannot make a debounced request look immediate, or an immediate one late.
 */
export async function requestDelay(
    page: Page,
    event: 'input' | 'keydown',
    requestPart: string,
    act: () => Promise<void>,
): Promise<number> {
    const measured = await page.evaluateHandle(
        ([type, part]) => {
            const delay = new Promise<number>((resolve, reject) => {
                let eventAt = Infinity;
                document.addEventListener(
                    type,
                    () => {
                        eventAt = performance.now();
                    },
                    { capture: true, once: true },
                );
                const observer = new PerformanceObserver((list) => {
                    const request = list
                        .getEntries()
                        .find(
                            (entry) =>
                                entry.name.includes(part) &&
                                entry.startTime >= eventAt,
                        );
                    if (!request) return;
                    observer.disconnect();
                    resolve(request.startTime - eventAt);
                });
                observer.observe({ type: 'resource' });
                setTimeout(
                    () => reject(new Error(`No request for ${part}`)),
                    20_000,
                );
            });
            // Reported when it is awaited below.
            delay.catch(() => undefined);
            return { delay };
        },
        [event, requestPart] as const,
    );
    await act();
    return measured.evaluate(({ delay }) => delay);
}
