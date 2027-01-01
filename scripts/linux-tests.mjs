// Usage: npm run test:linux -- <test files>
//        npm run test:linux -- --changed
// Runs test files of this worktree on Linux, in WSL, with the files as they are
// now, committed or not. `--changed` runs the browser tests that differ from the
// merge base with main. An app test gets the test build, as in `npm test`.
// linux-tests.sh does the part in WSL: it copies the files, installs what they
// need into folders of its own, and removes the copy. The run waits for full
// checks, and they wait for it. `npm run check:wait` waits for the run. The exit
// code is that of the tests.
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { createWriteStream, existsSync } from 'node:fs';
import { isAbsolute, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { failureText, takeSharedTurn } from './check-runner.mjs';
import { commandText, logDirectory, recordRun } from './run-record.mjs';

const usage =
    'Usage: npm run test:linux -- <test files>, or npm run test:linux -- --changed';
// The first command after a restart also starts the virtual machine.
const WSL_START_LIMIT_MS = 120_000;
const logPath = join(logDirectory, 'test-linux.log');

/**
 * The files to copy: all but `.env` files and what is in a folder named so.
 *
 * @param {string[]} files
 */
export function copiedFiles(files) {
    return files.filter((file) => !/(?:^|\/)\.env/iu.test(file));
}

/**
 * The test files named in `args`, as paths from `root` with forward slashes.
 *
 * @param {string[]} args
 * @param {string} root
 */
export function namedTests(args, root) {
    if (args.length === 0) throw new Error(usage);
    return args.map((arg) => {
        if (arg.startsWith('-') || !arg.endsWith('.test.ts'))
            throw new Error(`Not a test file: ${arg}\n${usage}`);
        const path = relative(root, resolve(root, arg)).replaceAll('\\', '/');
        if (path.startsWith('../') || isAbsolute(path))
            throw new Error(`${arg} is outside this worktree, ${root}`);
        if (!existsSync(resolve(root, path)))
            throw new Error(`${arg} does not exist.`);
        return path;
    });
}

/**
 * The browser tests in `root` that are new or differ from the merge base with
 * `main`, committed or not.
 *
 * @param {string} root
 */
export function changedBrowserTests(root) {
    const list = (/** @type {string[]} */ ...args) =>
        git(args, root).split('\0').filter(Boolean);
    const base = git(['merge-base', 'main', 'HEAD'], root).trim();
    return [
        ...list('diff', '--name-only', '--no-renames', '-z', base),
        ...list('ls-files', '-z', '--others', '--exclude-standard'),
    ]
        .filter(
            (path) =>
                path.endsWith('-browser.app.test.ts') &&
                existsSync(resolve(root, path)),
        )
        .toSorted();
}

/**
 * The command that runs `tests` in the copy, and whether it needs a browser.
 *
 * @param {string[]} tests
 */
export function linuxCommand(tests) {
    const browser = tests.some((path) => path.endsWith('.app.test.ts'));
    return {
        browser,
        command: [
            'npm',
            ...(browser ? ['test'] : ['run', 'test:files']),
            '--',
            ...tests,
        ],
    };
}

/**
 * The arguments of `wsl.exe` and what it reads: the names of the files to copy,
 * then those of the executable ones, whose mode Windows does not keep. `--exec`
 * starts Bash directly, whatever the login shell is.
 *
 * @param {{ root: string, files: string[], executables: string[], tests: string[] }} run
 */
export function wslArguments({ root, files, executables, tests }) {
    const [names, executableNames] = [files, executables].map((list) =>
        Buffer.from(list.map((name) => `${name}\0`).join('')),
    );
    const { browser, command } = linuxCommand(tests);
    return {
        args: [
            '--cd',
            root,
            '--exec',
            '/bin/bash',
            'scripts/linux-tests.sh',
            String(names.length),
            String(executableNames.length),
            browser ? 'browser' : 'no-browser',
            ...command,
        ],
        input: Buffer.concat([names, executableNames]),
    };
}

/** `wsl.exe` prints UTF-16 without it. */
const wslEnv = () => ({ ...process.env, WSL_UTF8: '1' });

/**
 * Throws unless WSL has a distribution with Bash.
 *
 * @param {string} [program]
 * @param {string[]} [args]
 */
export function checkWsl(
    program = 'wsl.exe',
    args = ['--exec', '/bin/bash', '--version'],
) {
    const { status, error, stdout, stderr } = spawnSync(program, args, {
        encoding: 'utf8',
        env: wslEnv(),
        stdio: ['ignore', 'pipe', 'pipe'],
        timeout: WSL_START_LIMIT_MS,
        windowsHide: true,
    });
    if (status === 0) return;
    const reason =
        error && 'code' in error && error.code === 'ENOENT'
            ? 'There is no wsl.exe.'
            : [error?.message, stdout, stderr]
                  .map((text) => text?.trim())
                  .filter(Boolean)
                  .join('\n');
    throw new Error(
        `test:linux needs WSL with a Linux distribution that has Bash. ${reason}`,
    );
}

/**
 * @param {string[]} args
 * @param {string} [cwd]
 */
function git(args, cwd) {
    return execFileSync('git', args, {
        cwd,
        encoding: 'utf8',
        maxBuffer: 64 * 1024 * 1024,
        windowsHide: true,
    });
}

/** The tracked and new files that exist, and which of them are executable. */
function worktreeFiles() {
    const list = (/** @type {string[]} */ ...options) =>
        git(['ls-files', '-z', ...options])
            .split('\0')
            .filter(Boolean);
    const files = copiedFiles(
        list('--cached', '--others', '--exclude-standard', '--deduplicate'),
    ).filter((file) => existsSync(file));
    const copied = new Set(files);
    const executables = list('--stage')
        .filter((entry) => entry.startsWith('100755 '))
        .map((entry) => entry.slice(entry.indexOf('\t') + 1))
        .filter((file) => copied.has(file));
    return { files, executables };
}

/**
 * Runs `wsl.exe` and returns its exit code. Its input stays open until it ends:
 * when this process is stopped, the input closes, and the script in WSL then
 * stops the tests and removes the copy. The output goes through this process,
 * because `wsl.exe` writes over earlier output when that is a file. `log` gets
 * it too.
 *
 * @param {ReturnType<typeof wslArguments>} run
 * @param {import('node:stream').Writable} [log]
 * @returns {Promise<number>}
 */
function runInWsl({ args, input }, log) {
    return new Promise((done, fail) => {
        const child = spawn('wsl.exe', args, {
            env: wslEnv(),
            stdio: ['pipe', 'pipe', 'pipe'],
            windowsHide: true,
        });
        child.stdout.pipe(process.stdout, { end: false });
        child.stderr.pipe(process.stderr, { end: false });
        if (log) {
            child.stdout.pipe(log, { end: false });
            child.stderr.pipe(log, { end: false });
        }
        // A script that fails early closes the pipe; its exit code says so.
        child.stdin.on('error', () => {});
        child.stdin.write(input);
        child.on('error', fail);
        child.on('close', (code) => {
            child.stdin.destroy();
            if (log) log.end(() => done(code ?? 1));
            else done(code ?? 1);
        });
    });
}

/** @param {ReturnType<typeof recordRun>} record */
async function main(record) {
    const root = process.cwd();
    const args = process.argv.slice(2);
    const changed = args.includes('--changed');
    if (changed && args.length > 1)
        throw new Error(`--changed takes no test files.\n${usage}`);
    const tests = changed ? changedBrowserTests(root) : namedTests(args, root);
    if (tests.length === 0) {
        const note = 'No browser test differs from main, so none was run.';
        record?.passedWith(note);
        console.log(note);
        return;
    }
    if (process.platform !== 'win32')
        throw new Error(
            'test:linux runs tests in WSL from Windows. Here, use npm run test:files -- <file>, or npm test -- <file> for an app test.',
        );
    if (changed) console.log(`Changed browser tests:\n${tests.join('\n')}`);
    checkWsl();
    const release = await takeSharedTurn(['test']);
    record?.turnCame();
    const started = Date.now();
    try {
        const code = await runInWsl(
            wslArguments({ root, ...worktreeFiles(), tests }),
            record && createWriteStream(logPath),
        );
        process.exitCode = code;
        if (code !== 0)
            record?.failed(failureText('test', { started, code, logPath }));
    } finally {
        release();
    }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
    const record = recordRun(
        commandText('npm run test:linux', process.argv.slice(2)),
    );
    try {
        await main(record);
    } catch (error) {
        const reason = error instanceof Error ? error.message : String(error);
        record?.failed(reason);
        console.error(reason);
        process.exitCode = 1;
    }
}
