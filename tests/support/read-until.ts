/**
 * Reads a value again and again until it is the expected one, and returns the
 * last value read, also when the time runs out, so that the caller's assertion
 * shows it. For a state that Playwright's own waits cannot express.
 */
export async function readUntil<T>(
    read: () => Promise<T>,
    done: (value: T) => boolean,
    timeout = 10_000,
): Promise<T> {
    const deadline = Date.now() + timeout;
    while (true) {
        const value = await read();
        if (done(value) || Date.now() >= deadline) return value;
        await new Promise((resolve) => setTimeout(resolve, 50));
    }
}
