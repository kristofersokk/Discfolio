import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

// A 100 px square with the dev indicator's element far outside it. A crop of
// both is larger than the square and its padding only if the indicator shows.
const page = `<!doctype html>
<style>
    body { margin: 0; }
    main { width: 100px; height: 100px; }
    nextjs-portal { position: fixed; left: 300px; top: 300px; width: 50px; height: 50px; }
</style>
<main><a href="/next">Next</a></main>
<nextjs-portal></nextjs-portal>`;

test('a shot hides the dev indicator, also after a click loads another page', async (context) => {
    const requested: string[] = [];
    const server = createServer((request, response) => {
        requested.push(request.url ?? '');
        response.writeHead(200, { 'Content-Type': 'text/html' });
        response.end(page);
    }).listen(0, '127.0.0.1');
    await once(server, 'listening');
    const dir = mkdtempSync(join(tmpdir(), 'discfolio-shot-'));
    context.after(() => {
        server.closeAllConnections();
        server.close();
        rmSync(dir, { recursive: true, force: true, maxRetries: 5 });
    });
    const { port } = server.address() as AddressInfo;

    async function shotSize(name: string, ...options: string[]) {
        const child = spawn(
            process.execPath,
            [
                fileURLToPath(new URL('../scripts/shot.mjs', import.meta.url)),
                '--url',
                `http://127.0.0.1:${port}/`,
                '--selector',
                'main',
                '--selector',
                'nextjs-portal',
                '--widths',
                '800',
                '--out',
                join(dir, name),
                ...options,
            ],
            { stdio: ['ignore', 'ignore', 'inherit'], windowsHide: true },
        );
        const [status] = (await once(child, 'exit')) as [number | null];
        assert.equal(status, 0);
        // A PNG file has its width and height in bytes 16 to 23.
        const png = readFileSync(join(dir, `${name}-800.png`));
        return [png.readUInt32BE(16), png.readUInt32BE(20)];
    }

    assert.deepEqual(await shotSize('first'), [116, 116]);
    assert.ok(!requested.includes('/next'));
    assert.deepEqual(await shotSize('clicked', '--click', 'a'), [116, 116]);
    assert.ok(requested.includes('/next'), 'the click loaded the next page');
});
