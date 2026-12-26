import assert from 'node:assert/strict';
import type { ChildProcess } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { test, type TestContext } from 'node:test';
import { waitForServer } from './support/wait-for-server.ts';

const running = { exitCode: null, signalCode: null } as ChildProcess;
const logs = () => 'the server log';

/** Starts a server that gives `statuses` in turn, and returns its URL. */
async function serverOf(context: TestContext, ...statuses: number[]) {
    const server = createServer((_request, response) =>
        response.writeHead(statuses.shift() ?? 200).end(),
    );
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    context.after(() => {
        server.close();
        server.closeAllConnections();
    });
    return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
}

test('waits past an answer that is not ready yet', async (context) => {
    const url = await serverOf(context, 404, 200);
    assert.equal((await waitForServer(url, running, { logs })).status, 200);
});

test('a server error fails at once with its status and the logs', async (context) => {
    // The next answer would be fine, so only failing at once rejects.
    for (const options of [{ logs }, { logs, ready: () => true }]) {
        const url = await serverOf(context, 500, 200);
        await assert.rejects(
            waitForServer(url, running, options),
            /HTTP 500[^]*the server log/u,
        );
    }
});

test('a server that exited fails with the logs', async () => {
    const exited = { exitCode: 3, signalCode: null } as ChildProcess;
    await assert.rejects(
        waitForServer('http://127.0.0.1:1', exited, { logs }),
        /exited \(3\)[^]*the server log/u,
    );
});
