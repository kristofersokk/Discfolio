import type { ChildProcess } from 'node:child_process';

/**
 * Waits until the server that `child` runs answers `url`, and returns that
 * answer. Fails with the server's logs when it exits or takes too long.
 */
export async function waitForServer(
    url: string,
    child: ChildProcess,
    {
        logs = () => '',
        ready = (response) => response.ok,
        timeout = 90_000,
    }: {
        logs?: () => string;
        ready?: (response: Response) => boolean;
        timeout?: number;
    } = {},
): Promise<Response> {
    const deadline = Date.now() + timeout;
    let last = 'no answer';
    while (Date.now() < deadline) {
        if (child.exitCode !== null || child.signalCode !== null)
            throw new Error(
                `The server exited (${child.exitCode ?? child.signalCode}) before it was ready:\n${logs()}`,
            );
        try {
            const response = await fetch(url, {
                signal: AbortSignal.timeout(deadline - Date.now()),
            });
            if (ready(response)) return response;
            last = `HTTP ${response.status}`;
        } catch {
            // The server may still be starting.
        }
        await new Promise((resolve) => setTimeout(resolve, 100));
    }
    throw new Error(
        `The server was not ready within ${timeout} ms (${last}):\n${logs()}`,
    );
}
