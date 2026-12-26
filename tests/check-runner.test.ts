import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test, type TestContext } from 'node:test';

const {
    failureExtract,
    fastChecks,
    levelChecks,
    planRun,
    runChecks,
    slowWarning,
    writeSummary,
} = (await import(
    new URL('../scripts/check-runner.mjs', import.meta.url).href
)) as typeof import('../scripts/check-runner.mjs');

const all = levelChecks('full');

test('the fast checks come first in the full run', () => {
    const order = planRun(all, undefined);
    assert.deepEqual(order.slice(0, fastChecks.length), fastChecks);
});

test('a failing fast check skips the slow checks and names them', async () => {
    const ran: string[] = [];
    const results = await runChecks(all, undefined, async (name) => {
        ran.push(name);
        return name === 'lint' ? 1 : 0;
    });
    assert.ok(!ran.includes('test'));
    assert.ok(!ran.includes('build'));
    assert.ok(!ran.includes('test:standalone'));
    assert.deepEqual(
        results.filter((r) => r.skipped).map((r) => r.name),
        ['test', 'build', 'test:standalone'],
    );
    assert.ok(ran.includes('typecheck'), 'other fast checks still run');
});

test('slow checks run when every fast check passes', async () => {
    const ran: string[] = [];
    await runChecks(all, undefined, async (name) => {
        ran.push(name);
        return 0;
    });
    assert.deepEqual(ran, planRun(all, undefined));
    assert.ok(ran.includes('test:standalone'));
});

test('named checks run exactly as named, even after a failure', async () => {
    const ran: string[] = [];
    const results = await runChecks(
        all,
        ['test', 'lint', 'build'],
        async (name) => {
            ran.push(name);
            return name === 'lint' ? 1 : 0;
        },
    );
    assert.deepEqual(ran, ['test', 'lint', 'build']);
    assert.ok(results.every((r) => !r.skipped));
});

test('the summary names each check with its exit code and seconds, replacing the last', async (context) => {
    const directory = mkdtempSync(join(tmpdir(), 'discfolio-summary-'));
    context.after(() => rmSync(directory, { recursive: true, force: true }));
    const path = join(directory, 'logs', 'summary.json');
    writeSummary(path, [{ name: 'build', code: 0, seconds: 99 }]);

    writeSummary(path, [
        { name: 'status:check', code: 0, seconds: 0.4567 },
        { name: 'lint', code: 1, seconds: 2 },
        { name: 'test', skipped: true },
    ]);

    assert.deepEqual(JSON.parse(readFileSync(path, 'utf8')), {
        checks: [
            { name: 'status:check', exitCode: 0, seconds: 0.5 },
            { name: 'lint', exitCode: 1, seconds: 2 },
            { name: 'test', skipped: true },
        ],
    });
});

test('the quick level is the fast checks only', () => {
    assert.deepEqual(levelChecks('quick'), [
        'status:check',
        'format:check',
        'lint',
        'typecheck',
        'windowshide:check',
        'apptest:check',
        'links:check',
        'disables:check',
    ]);
});

test('the full level is every check of CI and all the tests', () => {
    assert.deepEqual(levelChecks('full'), [
        ...levelChecks('quick'),
        'test',
        'build',
        'test:standalone',
    ]);
});

test('a full run over 5 minutes warns and points at the test timings', () => {
    const warning = slowWarning('full', 301) ?? '';
    assert.match(warning, /301s, over 5 minutes/u);
    assert.match(warning, /test-timings\.json/u);
    assert.equal(slowWarning('full', 300), undefined);
    assert.equal(slowWarning('quick', 301), undefined);
});

// A log file in a temporary folder, removed after the test.
function logOf(context: TestContext, lines: string[]) {
    const directory = mkdtempSync(join(tmpdir(), 'discfolio-log-'));
    context.after(() => rmSync(directory, { recursive: true, force: true }));
    const path = join(directory, 'check.log');
    writeFileSync(path, `${lines.join('\n')}\n`);
    return path;
}

test('a long failure prints 20 cut lines, then the number left out and the log', (context) => {
    const lines = Array.from(
        { length: 110 },
        (_, index) => `${index + 1} ${'x'.repeat(500)}`,
    );
    const path = logOf(context, lines);
    const written = readFileSync(path, 'utf8');

    const printed = failureExtract('lint', path).split('\n');

    assert.equal(printed.length, 21);
    assert.ok(printed.every((line) => line.length <= 200));
    assert.match(printed[0] ?? '', /^ {4}1 x+…$/u);
    assert.match(printed[19] ?? '', /^ {4}20 x+…$/u);
    assert.equal(printed[20], `    … 90 more lines in ${path}`);
    assert.equal(readFileSync(path, 'utf8'), written);
});

test('a short failure prints whole, without blank lines or colour codes', (context) => {
    const path = logOf(context, ['\u001b[31mbad.ts\u001b[39m', '', 'oh no']);

    assert.equal(failureExtract('lint', path), '    bad.ts\n    oh no');
});

test('a failing test run names every failing test before the errors', (context) => {
    const stack = Array.from(
        { length: 30 },
        (_, index) => `      at frame ${index}`,
    );
    const path = logOf(context, [
        '✖ first fails (2ms)',
        'ℹ fail 2',
        '✖ failing tests:',
        '',
        'test at tests\\a.test.ts:4:5',
        '✖ first fails (2ms)',
        '  AssertionError: boom',
        ...stack,
        '',
        'test at tests\\b.test.ts:5:5',
        '✖ second fails (1ms)',
        '  AssertionError: bang',
    ]);

    const printed = failureExtract('test', path).split('\n');

    assert.deepEqual(printed.slice(0, 5), [
        '    ✖ failing tests:',
        '    ✖ first fails (2ms)',
        '    ✖ second fails (1ms)',
        '    test at tests\\a.test.ts:4:5',
        '      AssertionError: boom',
    ]);
    assert.equal(printed.length, 21);
    // 39 lines that are not blank, the two before the summary included.
    assert.equal(printed[20], `    … 19 more lines in ${path}`);
});

test('a test run cut short names the failed tests before other errors', (context) => {
    const path = logOf(context, [
        '✔ passes (1ms)',
        'Error: the server stopped',
        '  ✖ first fails (2ms)',
    ]);

    assert.equal(
        failureExtract('test', path),
        `      ✖ first fails (2ms)\n    Error: the server stopped\n    … 1 more line in ${path}`,
    );
});

test('a test run that failed before any test prints its output', (context) => {
    const path = logOf(context, ['Cannot find module', 'code: 1']);

    assert.equal(
        failureExtract('test', path),
        '    Cannot find module\n    code: 1',
    );
});

/** Real output of a failing build, see the README in its folder. */
const buildLog = (name: string) =>
    join('tests', 'fixtures', 'failed-builds', `${name}.txt`);

for (const [check, name, start] of [
    [
        'build',
        'build-missing-module',
        [
            'Error: Turbopack build failed with 1 error:',
            './src/app/tmp-broken/page.tsx:1:1',
            "Error: Module not found: Can't resolve './gone'",
        ],
    ],
    [
        'test',
        'test-missing-module',
        [
            'Error: Turbopack build failed with 1 error:',
            './src/app/tmp-broken/page.tsx:1:1',
            "Error: Module not found: Can't resolve './gone'",
        ],
    ],
    [
        'build',
        'build-type-error',
        [
            "src/app/tmp-broken/page.tsx(1,7): error TS2322: Type 'string' is not assignable to type 'number'.",
        ],
    ],
    [
        'test',
        'test-type-error',
        [
            "src/app/tmp-broken/page.tsx(1,7): error TS2322: Type 'string' is not assignable to type 'number'.",
        ],
    ],
    [
        'build',
        'build-prerender-error',
        [
            'Error occurred prerendering page "/tmp-broken". Read more: https://nextjs.org/docs/messages/prerender-error',
            'RangeError: boom',
        ],
    ],
] as const) {
    test(`the extract of ${name} starts at the error and names the log`, () => {
        const path = buildLog(name);

        const printed = failureExtract(check, path).split('\n');

        assert.deepEqual(
            printed.slice(0, start.length),
            start.map((line) => `    ${line}`),
        );
        assert.ok(printed.length <= 21);
        assert.ok(printed.every((line) => line.length <= 200));
        assert.doesNotMatch(printed.join('\n'), /Dynamic filesystem access/u);
        const total = readFileSync(path, 'utf8')
            .split('\n')
            .filter((line) => line.trim() !== '').length;
        assert.equal(
            printed.at(-1),
            `    … ${total - printed.length + 1} more lines in ${path}`,
        );
    });
}

test('a build failure without a known error prints its output', (context) => {
    const path = logOf(context, ['▲ Next.js', 'Segmentation fault']);

    assert.equal(
        failureExtract('build', path),
        '    ▲ Next.js\n    Segmentation fault',
    );
});

test('an error after the build warnings is still printed', (context) => {
    const path = logOf(context, [
        'a.ts(1,1): error TS1: first',
        'Turbopack build encountered 1 warning:',
        'Warning: Dynamic filesystem access',
        'Error: second',
    ]);

    assert.equal(
        failureExtract('build', path),
        `    a.ts(1,1): error TS1: first\n    Error: second\n    … 2 more lines in ${path}`,
    );
});
