import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { test, type TestContext } from 'node:test';

const { annotationCommands, failureAnnotations } = (await import(
    new URL('../scripts/check-runner.mjs', import.meta.url).href
)) as typeof import('../scripts/check-runner.mjs');

function temporaryFolder(context: TestContext) {
    const folder = mkdtempSync(join(tmpdir(), 'discfolio-annotations-'));
    context.after(() => rmSync(folder, { recursive: true, force: true }));
    return folder;
}

function logOf(context: TestContext, lines: string[]) {
    const path = join(temporaryFolder(context), 'check.log');
    writeFileSync(path, lines.join('\n'));
    return path;
}

const testRun = join('tests', 'fixtures', 'failed-tests', 'test-run.txt');

test('each failing test has an annotation with its name, place and error', () => {
    const annotations = failureAnnotations('test', testRun);

    assert.deepEqual(
        annotations.map(({ title, file, line }) => [title, file, line]),
        [
            ['top, 100%: fails', 'tests/a.test.mjs', 2],
            ['inner fails', 'tests/a.test.mjs', 3],
            ['sub fails', 'tests/a.test.mjs', 4],
            ['cause', 'tests/a.test.mjs', 6],
            ['slow', 'tests/a.test.mjs', 7],
            ['tests/b.test.mjs', 'tests/b.test.mjs', 1],
            ['tests/c.test.mjs', 'tests/c.test.mjs', 1],
        ],
    );
    const messages = annotations.map(({ message }) => message);
    assert.match(
        messages[0] ?? '',
        /^AssertionError .*\n\+ actual - expected/u,
    );
    assert.match(messages[0] ?? '', /\+ {3}a: 1,\n- {3}a: 2,/u);
    // A line of the error that looks like a test's name starts no annotation.
    assert.equal(messages[1], 'Error: boom\n✖ odd line\nsecond');
    assert.equal(messages[3], 'Error: outer\n[cause]: Error: inner');
    assert.equal(messages[4], "'test timed out after 20ms'");
    assert.doesNotMatch(messages.join('\n'), /^\s*at /mu);
});

test('a test file that failed outside its tests is explained by its output', () => {
    const messages = failureAnnotations('test', testRun).map(
        ({ message }) => message,
    );

    assert.match(messages[5] ?? '', /Error: crash at load/u);
    assert.match(
        messages[6] ?? '',
        /This activity created the error "Error: late"/u,
    );
});

test('a failed check without tests has one annotation with its extract', (context) => {
    const path = logOf(context, ['\u001b[31mbad.ts\u001b[39m', '', 'oh no']);

    assert.deepEqual(failureAnnotations('lint', path), [
        { title: 'lint failed', message: 'bad.ts\noh no' },
    ]);
});

test('a check that failed without output still has an annotation', (context) => {
    assert.deepEqual(failureAnnotations('lint', logOf(context, [])), [
        { title: 'lint failed', message: 'The check printed nothing.' },
    ]);
});

test('a test run without failing tests has one annotation for the check', () => {
    const [annotation, ...others] = failureAnnotations(
        'test',
        join('tests', 'fixtures', 'failed-builds', 'test-missing-module.txt'),
    );

    assert.equal(others.length, 0);
    assert.equal(annotation?.title, 'test failed');
    assert.match(annotation?.message ?? '', /^Error: Turbopack build failed/u);
});

test('an annotation is one line that GitHub reads back unchanged', () => {
    assert.deepEqual(
        annotationCommands([
            [
                {
                    title: 'a, 100%: b',
                    file: 'tests/a.test.ts',
                    line: 4,
                    message: 'one: 5%, two\nthree',
                },
            ],
            [{ title: 'lint failed', message: 'oh no' }],
        ]),
        [
            '::error file=tests/a.test.ts,line=4,title=a%2C 100%25%3A b::one: 5%25, two%0Athree',
            '::error title=lint failed::oh no',
        ],
    );
});

test('at most 10 annotations are printed, one of them for each failed check', () => {
    const tests = Array.from({ length: 12 }, (_, index) => ({
        title: `test ${index + 1}`,
        message: 'boom',
    }));

    const commands = annotationCommands([
        tests,
        [{ title: 'build failed', message: 'no' }],
    ]);

    assert.equal(commands.length, 10);
    assert.equal(commands[0], '::error title=test 1::boom');
    assert.equal(commands[8], '::error title=test 9::boom');
    assert.equal(
        commands[9],
        '::error title=build failed::no%0A… 3 more failures are only in the log',
    );
});

/** Runs the check runner in a folder whose `lint` check fails. */
function failLint(context: TestContext, githubActions: string | undefined) {
    const folder = temporaryFolder(context);
    writeFileSync(
        join(folder, 'package.json'),
        JSON.stringify({ scripts: { lint: 'node lint.mjs' } }),
    );
    writeFileSync(
        join(folder, 'lint.mjs'),
        "console.log('bad.ts');\nprocess.exitCode = 1;\n",
    );
    const env: NodeJS.ProcessEnv = {
        ...process.env,
        GITHUB_ACTIONS: githubActions,
    };
    if (githubActions === undefined) delete env.GITHUB_ACTIONS;
    const { status, stdout } = spawnSync(
        process.execPath,
        [resolve('scripts', 'check.mjs'), 'lint'],
        { cwd: folder, encoding: 'utf8', env, windowsHide: true },
    );
    assert.equal(status, 1);
    return stdout.split('\n').filter((line) => line.startsWith('::'));
}

test('the check runner prints annotations in GitHub Actions only', (context) => {
    assert.deepEqual(failLint(context, 'true'), [
        '::error title=lint failed::bad.ts',
    ]);
    assert.deepEqual(failLint(context, undefined), []);
});
