import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import {
    existsSync,
    mkdirSync,
    mkdtempSync,
    rmSync,
    writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test, type TestContext } from 'node:test';
import { fileURLToPath } from 'node:url';

const { writeRecord } = (await import(
    new URL('../scripts/demo-record.mjs', import.meta.url).href
)) as typeof import('../scripts/demo-record.mjs');

const shotScript = fileURLToPath(
    new URL('../scripts/shot.mjs', import.meta.url),
);

/**
 * A checkout whose demo script is `demo`, so no real demo is started. The shot
 * starts `demo` detached, where a failing test cannot stop it, so it has to end
 * on its own.
 */
function checkoutWithDemo(context: TestContext, demo: string) {
    const root = mkdtempSync(join(tmpdir(), 'discfolio-shot-'));
    const stops: (() => Promise<void>)[] = [];
    context.after(async () => {
        for (const stop of stops) await stop();
        rmSync(root, { recursive: true, force: true, maxRetries: 5 });
    });
    mkdirSync(join(root, 'scripts'));
    writeFileSync(join(root, 'scripts', 'demo-mode.mjs'), demo);
    return {
        root,
        /** Starts a program that runs until it is stopped. */
        startProgram(script: string, ...args: string[]) {
            const child = spawn(process.execPath, [script, ...args], {
                cwd: root,
                stdio: 'ignore',
                windowsHide: true,
            });
            const exited = once(child, 'exit');
            const stop = async () => {
                child.kill();
                await exited;
            };
            stops.push(stop);
            return { pid: child.pid ?? 0, stop };
        },
    };
}

/** Runs `npm run shot` in `root`, with a time limit far below its own 180 s. */
function startShot(root: string) {
    const env = { ...process.env };
    delete env.DISCFOLIO_NEXT_DIST_DIR;
    const child = spawn(
        process.execPath,
        [shotScript, '--url', 'demo', '--selector', 'main', '--out', 'x'],
        {
            cwd: root,
            env,
            stdio: ['ignore', 'pipe', 'pipe'],
            timeout: 30_000,
            windowsHide: true,
        },
    );
    const output = { stdout: '', stderr: '' };
    child.stdout.on('data', (chunk) => (output.stdout += chunk));
    child.stderr.on('data', (chunk) => (output.stderr += chunk));
    const ended = once(child, 'close').then(([status]) => ({
        status: status as number | null,
        ...output,
    }));
    return {
        ended,
        /** Waits until the shot has printed `text`, or has ended. */
        async printed(text: RegExp) {
            // A shot that runs into the time limit has a signal, not a code.
            while (
                !text.test(output.stdout) &&
                child.exitCode === null &&
                child.signalCode === null
            )
                await Promise.race([once(child.stdout, 'data'), ended]);
            assert.match(output.stdout, text);
        },
    };
}

test('a demo that exits during start fails the shot and names the cause', async (context) => {
    const { root } = checkoutWithDemo(
        context,
        `throw new Error('The seed data is broken.');`,
    );
    const result = await startShot(root).ended;
    assert.equal(result.status, 1, 'the shot kept waiting for the demo');
    assert.match(result.stderr, /The demo exited before it was ready/u);
    assert.match(result.stderr, /The seed data is broken\./u);
});

test('a demo started elsewhere that exits while the shot waits fails the shot', async (context) => {
    const { root, startProgram } = checkoutWithDemo(
        context,
        // Keeps running only as the demo started here, not as one of the shot's.
        `if (process.argv[2] === 'stay') setInterval(() => {}, 1000);`,
    );
    const demo = startProgram('scripts/demo-mode.mjs', 'stay');
    writeRecord({ status: 'starting', pid: demo.pid }, root);
    const shot = startShot(root);
    await shot.printed(/still starting/u);
    await demo.stop();
    const result = await shot.ended;
    assert.equal(result.status, 1, 'the shot kept waiting for the demo');
    assert.match(
        result.stderr,
        new RegExp(
            `The demo that was already starting \\(process ${demo.pid}\\) exited before it was ready`,
            'u',
        ),
    );
});

test('a shot whose demo gives way to another one waits for that one', async (context) => {
    const { root, startProgram } = checkoutWithDemo(
        context,
        `import { copyFileSync } from 'node:fs';
copyFileSync('other-demo.json', '.scratch/demo.json');`,
    );
    writeFileSync(join(root, 'other.mjs'), 'setInterval(() => {}, 1000);');
    const other = startProgram('other.mjs');
    // Recorded between the shot's look for a demo and its own demo's start.
    writeFileSync(
        join(root, 'other-demo.json'),
        JSON.stringify({ status: 'starting', pid: other.pid }),
    );
    const shot = startShot(root);
    await shot.printed(/Another demo is already starting/u);
    await other.stop();
    const result = await shot.ended;
    assert.equal(result.status, 1, 'the shot kept waiting for the demo');
    assert.match(
        result.stderr,
        new RegExp(`already starting \\(process ${other.pid}\\) exited`, 'u'),
    );
});

test(
    'a shot started before the first one has its demo recorded waits for that demo',
    { skip: process.platform !== 'win32' && 'only Windows locks the log' },
    async (context) => {
        const { root } = checkoutWithDemo(
            context,
            // Records itself late, as on a busy machine, and ends when told to,
            // or after a while, should the test fail before that.
            `import { existsSync, writeFileSync } from 'node:fs';
writeFileSync('demo-started', '');
setTimeout(() => {
    writeFileSync('.scratch/demo.json', JSON.stringify({ status: 'starting', pid: process.pid }));
    setInterval(() => existsSync('demo-stop') && process.exit(), 50);
}, 3000);
setTimeout(() => process.exit(), 20_000);`,
        );
        const first = startShot(root);
        await first.printed(/starting one in the background/u);
        const deadline = Date.now() + 15_000;
        while (!existsSync(join(root, 'demo-started'))) {
            assert.ok(Date.now() < deadline, 'the first demo did not start');
            await new Promise((resolve) => setTimeout(resolve, 50));
        }
        const second = startShot(root);
        try {
            await second.printed(/already starting|still starting/u);
        } finally {
            writeFileSync(join(root, 'demo-stop'), '');
            await Promise.all([first.ended, second.ended]);
        }
        assert.match(
            (await second.ended).stderr,
            /already starting \(process \d+\) exited/u,
        );
    },
);
