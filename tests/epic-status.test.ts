import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import {
    chmodSync,
    cpSync,
    mkdirSync,
    mkdtempSync,
    readFileSync,
    rmSync,
    writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const {
    addEpic,
    findMismatches,
    findUnclaimedEpics,
    listByStatus,
    setBlockers,
    setStatus,
    setStatusWithNote,
    syncMaps,
} = (await import(
    new URL('../scripts/epic-status.mjs', import.meta.url).href
)) as typeof import('../scripts/epic-status.mjs');

function write(root: string, path: string, text: string) {
    const full = join(root, path);
    mkdirSync(join(full, '..'), { recursive: true });
    writeFileSync(full, text);
}

function read(root: string, path: string) {
    return readFileSync(join(root, path), 'utf8');
}

// One epic with two tickets, one of them also listed as an open follow-up.
function fixture(
    overrides: { ticket?: string; epic?: string; followUp?: string } = {},
) {
    const root = mkdtempSync(join(tmpdir(), 'discfolio-status-'));
    write(
        root,
        'map.md',
        `# Epic map

| Epic                                | Blocked by | Status   |
| ----------------------------------- | ---------- | -------- |
| [01: First](01-first/spec.md)       |            | ${(overrides.epic ?? 'claimed').padEnd(8)} |

## Open follow-ups

| Issue                                       | Status       |
| ------------------------------------------- | ------------ |
| [01/02: Later](01-first/issues/02-later.md) | ${(overrides.followUp ?? 'needs-triage').padEnd(12)} |
`,
    );
    write(root, '01-first/spec.md', '# 01: First\n\nStatus: claimed\n');
    write(
        root,
        '01-first/map.md',
        `# 01: First map

| Ticket                         | Blocked by | Status       |
| ------------------------------ | ---------- | ------------ |
| [01: Now](./issues/01-now.md)  | None       | ready-for-agent |
| [02: Later](./issues/02-later.md) | None    | needs-triage |
`,
    );
    write(
        root,
        '01-first/issues/01-now.md',
        `# 01: Now\n\n**Status:** ${overrides.ticket ?? 'ready-for-agent'}\n`,
    );
    write(
        root,
        '01-first/issues/02-later.md',
        '# 02: Later\n\n**Status:** needs-triage\n',
    );
    return root;
}

async function withFixture(
    overrides: Parameters<typeof fixture>[0],
    body: (root: string) => void | Promise<void>,
) {
    const root = fixture(overrides);
    try {
        await body(root);
    } finally {
        rmSync(root, { recursive: true, force: true });
    }
}

test('matching statuses pass', async () => {
    await withFixture({ epic: 'claimed' }, (root) => {
        assert.deepEqual(findMismatches(root), []);
    });
});

test('a ticket that differs from its epic map is named with both files', async () => {
    await withFixture({ ticket: 'resolved' }, (root) => {
        const [message = '', ...rest] = findMismatches(root);
        assert.equal(rest.length, 0);
        assert.match(message, /01-now\.md says resolved/);
        assert.match(message, /01-first\/map\.md says ready-for-agent/);
    });
});

test('an epic that differs from the main map is named with both files', async () => {
    await withFixture({ epic: 'resolved' }, (root) => {
        const [message = '', ...rest] = findMismatches(root);
        assert.equal(rest.length, 0);
        assert.match(message, /01-first\/spec\.md says claimed/);
        assert.match(message, /map\.md says resolved/);
    });
});

test('an open follow-up that differs from its issue is reported', async () => {
    await withFixture({ followUp: 'wontfix' }, (root) => {
        const [message = '', ...rest] = findMismatches(root);
        assert.equal(rest.length, 0);
        assert.match(message, /02-later\.md says needs-triage/);
        assert.match(message, /map\.md says wontfix/);
    });
});

test('setting a ticket status updates the issue, the epic map and the follow-up row', async () => {
    await withFixture({}, async (root) => {
        const changed = await setStatus(root, '01/02', 'ready-for-agent');
        assert.equal(changed.length, 3);
        assert.match(
            read(root, '01-first/issues/02-later.md'),
            /\*\*Status:\*\* ready-for-agent\n/,
        );
        assert.match(
            read(root, '01-first/map.md'),
            /\| \[02: Later\]\(\.\/issues\/02-later\.md\) \| None\s+\| ready-for-agent \|/,
        );
        const main = read(root, 'map.md');
        assert.match(main, /02-later\.md\) \| ready-for-agent\s+\|/);
        assert.deepEqual(findMismatches(root), []);
    });
});

test('a longer status widens the column so the table stays aligned', async () => {
    await withFixture({}, async (root) => {
        await setStatus(root, '01', 'ready-for-agent');
        const table = read(root, 'map.md')
            .split('\n')
            .filter(
                (line) =>
                    line.startsWith('| [01: First]') ||
                    line.startsWith('| Epic') ||
                    line.startsWith('| ---'),
            )
            .slice(0, 3);
        assert.equal(new Set(table.map((line) => line.length)).size, 1);
        assert.deepEqual(findMismatches(root), []);
    });
});

test('setting an epic status updates the spec and the main map', async () => {
    await withFixture({}, async (root) => {
        await setStatus(root, '01/01', 'resolved');
        await setStatus(root, '01', 'resolved');
        assert.match(read(root, '01-first/spec.md'), /^Status: resolved$/m);
        assert.match(read(root, 'map.md'), /\| resolved\s+\|\n\n## Open/);
        assert.deepEqual(findMismatches(root), []);
    });
});

test('an unknown status is refused and nothing changes', async () => {
    await withFixture({}, async (root) => {
        await assert.rejects(
            setStatus(root, '01/01', 'done'),
            /Unknown status "done"/,
        );
        assert.deepEqual(findMismatches(root), []);
        assert.match(
            read(root, '01-first/issues/01-now.md'),
            /ready-for-agent/,
        );
    });
});

test('an unknown ticket or epic is refused', async () => {
    await withFixture({}, async (root) => {
        await assert.rejects(
            setStatus(root, '01/09', 'resolved'),
            /No ticket 01\/09/,
        );
        await assert.rejects(setStatus(root, '09', 'resolved'), /No epic 09/);
        await assert.rejects(setStatus(root, 'abc', 'resolved'), /Expected NN/);
    });
});

test('resolving a ticket removes its open follow-up row', async () => {
    await withFixture({}, async (root) => {
        await setStatus(root, '01/02', 'resolved');
        const main = read(root, 'map.md');
        assert.doesNotMatch(main, /02-later\.md/);
        assert.match(main, /\| Issue /);
        assert.match(
            read(root, '01-first/issues/02-later.md'),
            /\*\*Status:\*\* resolved\n/,
        );
        assert.match(
            read(root, '01-first/map.md'),
            /02-later\.md\) .*resolved/,
        );
        assert.deepEqual(findMismatches(root), []);
    });
});

// Two follow-ups, of which 01/02 is the widest row.
const wideFollowUps = `# Epic map

| Epic                          | Blocked by | Status  |
| ----------------------------- | ---------- | ------- |
| [01: First](01-first/spec.md) |            | claimed |

## Open follow-ups

| Issue                                                                | Status       |
| -------------------------------------------------------------------- | ------------ |
| [01/01: Now](01-first/issues/01-now.md)                              | needs-info   |
| [01/02: Later, with a much longer title](01-first/issues/02-later.md) | needs-triage |
`;

test('closing the ticket of the widest follow-up row leaves the epic map formatted', async () => {
    for (const status of ['resolved', 'wontfix'])
        await withFixture({}, async (root) => {
            write(root, 'map.md', wideFollowUps);
            const changed = await setStatus(root, '01/02', status);
            assert.equal(changed.length, 3);
            assert.equal(
                read(root, 'map.md'),
                `# Epic map

| Epic                          | Blocked by | Status  |
| ----------------------------- | ---------- | ------- |
| [01: First](01-first/spec.md) |            | claimed |

## Open follow-ups

| Issue                                   | Status     |
| --------------------------------------- | ---------- |
| [01/01: Now](01-first/issues/01-now.md) | needs-info |
`,
            );
        });
});

test('a follow-up is not removed from a map with conflict markers, and nothing is written', async () => {
    await withFixture({}, async (root) => {
        const conflicted = `${wideFollowUps}<<<<<<< HEAD\n=======\n>>>>>>> other\n`;
        write(root, 'map.md', conflicted);
        await assert.rejects(setStatus(root, '01/02', 'resolved'), {
            message: /conflict markers/u,
        });
        assert.equal(read(root, 'map.md'), conflicted);
        assert.match(
            read(root, '01-first/issues/02-later.md'),
            /\*\*Status:\*\* needs-triage\n/,
        );
    });
});

test('a missing map row is reported as a warning', async () => {
    await withFixture({}, async (root) => {
        write(root, '01-first/map.md', '# 01: First map\n');
        write(root, 'map.md', '# Epic map\n');
        const warnings: string[] = [];
        const changed = await setStatus(root, '01/01', 'claimed', (message) =>
            warnings.push(message),
        );
        assert.equal(changed.length, 1);
        assert.equal(warnings.length, 1);
        assert.match(
            warnings[0] ?? '',
            /01-first\/map\.md has no row for ticket 01\/01/,
        );
        await setStatus(root, '01', 'resolved', (message) =>
            warnings.push(message),
        );
        assert.match(warnings[1] ?? '', /map\.md: no row for 01, .*spec\.md/);
    });
});

// A resolved epic whose open ticket 02 has no row under Open follow-ups.
function resolvedWithoutFollowUp(root: string) {
    write(root, '01-first/spec.md', '# 01: First\n\nStatus: resolved\n');
    write(
        root,
        '01-first/issues/01-now.md',
        '# 01: Now\n\n**Status:** resolved\n',
    );
    write(
        root,
        '01-first/map.md',
        `# 01: First map

| Ticket                         | Blocked by | Status       |
| ------------------------------ | ---------- | ------------ |
| [01: Now](./issues/01-now.md)  | None       | resolved     |
| [02: Later](./issues/02-later.md) | None    | needs-triage |
`,
    );
    const main = read(root, 'map.md')
        .replace(/^\| \[01\/02.*\n/mu, '')
        .replace(/claimed /u, 'resolved');
    write(root, 'map.md', main);
}

test('an open ticket in a resolved epic without a follow-up row is named', async () => {
    await withFixture({}, (root) => {
        resolvedWithoutFollowUp(root);
        const [message = '', ...rest] = findMismatches(root);
        assert.equal(rest.length, 0);
        assert.match(message, /01\/02/);
        assert.match(message, /Open follow-ups/);
    });
});

test('a resolved epic whose open ticket has a follow-up row passes', async () => {
    await withFixture({ epic: 'resolved' }, (root) => {
        setStatus(root, '01/01', 'resolved');
        write(root, '01-first/spec.md', '# 01: First\n\nStatus: resolved\n');
        assert.deepEqual(findMismatches(root), []);
    });
});

test('an open ticket in an unresolved epic needs no follow-up row', async () => {
    await withFixture({}, (root) => {
        const main = read(root, 'map.md').replace(/^\| \[01\/02.*\n/mu, '');
        write(root, 'map.md', main);
        assert.deepEqual(findMismatches(root), []);
    });
});

function followUpSection(root: string) {
    return read(root, 'map.md').split('## Open follow-ups\n')[1] ?? '';
}

function followUpNames(root: string) {
    return [...followUpSection(root).matchAll(/^\| \[(\d+\/\d+):/gmu)].map(
        (match) => match[1],
    );
}

test('resolving an epic adds a follow-up row for each open ticket without one', async () => {
    for (const hasRow of [true, false])
        await withFixture({}, async (root) => {
            if (!hasRow)
                write(
                    root,
                    'map.md',
                    read(root, 'map.md').replace(/^\| \[01\/02.*\n/mu, ''),
                );
            const changed = await setStatus(root, '01', 'resolved');
            assert.deepEqual(changed, [
                join(root, '01-first', 'spec.md'),
                join(root, 'map.md'),
            ]);
            assert.deepEqual(followUpNames(root), ['01/01', '01/02']);
            assert.match(
                followUpSection(root),
                /01-now\.md\).*ready-for-agent/,
            );
            assert.deepEqual(findMismatches(root), []);
            const map = read(root, 'map.md');
            await setStatus(root, '01', 'resolved');
            assert.equal(read(root, 'map.md'), map);
        });
});

test('reopening a ticket of a resolved epic adds its follow-up row once', async () => {
    await withFixture({}, async (root) => {
        resolvedWithoutFollowUp(root);
        await setStatus(root, '01/02', 'resolved');
        assert.deepEqual(followUpNames(root), []);
        for (const status of ['needs-info', 'claimed']) {
            await setStatus(root, '01/01', status);
            assert.deepEqual(followUpNames(root), ['01/01']);
            assert.match(
                followUpSection(root),
                new RegExp(`01-now\\.md\\) +\\| ${status} `, 'u'),
            );
            assert.deepEqual(findMismatches(root), []);
        }
    });
});

test('resolving an epic without open tickets changes no follow-up row', async () => {
    await withFixture({}, async (root) => {
        await setStatus(root, '01/01', 'resolved');
        await setStatus(root, '01/02', 'wontfix');
        // A row that links no ticket, in a table that is not formatted.
        const row = '| [02/01: Other](02-other/issues/01-other.md) | claimed |';
        write(root, 'map.md', `${read(root, 'map.md')}${row}\n`);
        const before = followUpSection(root);
        await setStatus(root, '01', 'resolved');
        assert.equal(followUpSection(root), before);
    });
});

test('resolving an epic or reopening a ticket is refused, and nothing is written, with conflict markers in the epic map', async () => {
    const markers = '<<<<<<< HEAD\n=======\n>>>>>>> other\n';
    const paths = [
        'map.md',
        '01-first/spec.md',
        '01-first/map.md',
        '01-first/issues/01-now.md',
        '01-first/issues/02-later.md',
    ];
    const refused = async (root: string, reference: string, status: string) => {
        write(root, 'map.md', `${read(root, 'map.md')}${markers}`);
        const before = paths.map((path) => read(root, path));
        await assert.rejects(setStatus(root, reference, status), {
            message: /conflict markers/u,
        });
        assert.deepEqual(
            paths.map((path) => read(root, path)),
            before,
        );
    };
    await withFixture({}, (root) => refused(root, '01', 'resolved'));
    await withFixture({}, async (root) => {
        await setStatus(root, '01/01', 'resolved');
        await setStatus(root, '01/02', 'resolved');
        await refused(root, '01', 'resolved');
    });
    await withFixture({}, async (root) => {
        resolvedWithoutFollowUp(root);
        await refused(root, '01/01', 'needs-triage');
    });
});

test('a follow-ups table that cannot take the new row is named as a warning', async () => {
    await withFixture({}, async (root) => {
        const main = read(root, 'map.md').split('## Open follow-ups')[0] ?? '';
        write(
            root,
            'map.md',
            `${main}## Open follow-ups\n\n| Issue | Status | Note |\n| --- | --- | --- |\n`,
        );
        const warnings: string[] = [];
        await setStatus(root, '01', 'resolved', (message) =>
            warnings.push(message),
        );
        assert.equal(warnings.length, 1);
        assert.match(warnings[0] ?? '', /^warning: .*Status/u);
    });
});

const integration = 'integration/01-first';

test('an integration branch for an epic main shows as ready-for-agent is named with the fix', async () => {
    await withFixture({ epic: 'ready-for-agent' }, (root) => {
        const mainMap = read(root, 'map.md');
        const [message = '', ...rest] = findUnclaimedEpics(mainMap, [
            integration,
        ]);
        assert.equal(rest.length, 0);
        assert.match(message, /epic 01 /);
        assert.match(message, /ready-for-agent/);
        assert.match(message, /integration\/01-first/);
        assert.match(message, /npm run status -- 01 claimed/);
    });
});

test('claimed and resolved epics with integration branches pass', async () => {
    for (const epic of ['claimed', 'resolved'])
        await withFixture({ epic }, (root) => {
            const mainMap = read(root, 'map.md');
            assert.deepEqual(findUnclaimedEpics(mainMap, [integration]), []);
        });
});

// Runs `status.mjs` in `cwd`, without the Git variables a hook sets.
function runStatus(cwd: string, ...args: string[]) {
    const env: NodeJS.ProcessEnv = {
        ...process.env,
        GIT_CEILING_DIRECTORIES: tmpdir(),
    };
    for (const key of Object.keys(env))
        if (key.startsWith('GIT_') && key !== 'GIT_CEILING_DIRECTORIES')
            delete env[key];
    const script = fileURLToPath(
        new URL('../scripts/status.mjs', import.meta.url),
    );
    return spawnSync(process.execPath, [script, ...args], {
        cwd,
        env,
        encoding: 'utf8',
        windowsHide: true,
    });
}

function runCheck(cwd: string) {
    return runStatus(cwd, '--check');
}

function git(cwd: string, ...args: string[]) {
    execFileSync(
        'git',
        ['-c', 'user.name=Test', '-c', 'user.email=test@example.com', ...args],
        { cwd, stdio: 'ignore', windowsHide: true },
    );
}

// A project folder holding the fixture epic tree, with epic 01 and its spec
// showing `status`.
function withProject(status: string, body: (project: string) => void) {
    const project = mkdtempSync(join(tmpdir(), 'discfolio-claims-'));
    const root = fixture({ epic: status });
    try {
        cpSync(root, join(project, 'docs/epics'), { recursive: true });
        write(
            project,
            'docs/epics/01-first/spec.md',
            `# 01: First\n\nStatus: ${status}\n`,
        );
        body(project);
    } finally {
        rmSync(root, { recursive: true, force: true });
        rmSync(project, { recursive: true, force: true });
    }
}

test('the check reads the epic map on main, also from a worktree on another branch', () => {
    withProject('ready-for-agent', (project) => {
        git(project, 'init', '--initial-branch=main');
        git(project, 'add', '.');
        git(project, 'commit', '-m', 'Plan');
        const worktree = join(project, 'worktree');
        git(project, 'worktree', 'add', '-b', integration, worktree);
        // The claim is only on the integration branch.
        setStatus(join(worktree, 'docs/epics'), '01', 'claimed');
        git(worktree, 'commit', '-am', 'Claim');

        const missed = runCheck(worktree);
        assert.equal(missed.status, 1);
        assert.match(missed.stderr, /epic 01 as ready-for-agent/);

        setStatus(join(project, 'docs/epics'), '01', 'claimed');
        git(project, 'commit', '-am', 'Claim');
        const claimed = runCheck(worktree);
        assert.equal(claimed.status, 0, claimed.stderr);
    });
});

test('a claim on main passes before it is committed', () => {
    withProject('ready-for-agent', (project) => {
        git(project, 'init', '--initial-branch=main');
        git(project, 'add', '.');
        git(project, 'commit', '-m', 'Plan');
        git(project, 'branch', integration);
        assert.equal(runCheck(project).status, 1);

        setStatus(join(project, 'docs/epics'), '01', 'claimed');
        const claimed = runCheck(project);
        assert.equal(claimed.status, 0, claimed.stderr);
    });
});

test('the check passes without a main branch or a Git repository', () => {
    withProject('ready-for-agent', (project) => {
        const noRepository = runCheck(project);
        assert.equal(noRepository.status, 0, noRepository.stderr);

        git(project, 'init', `--initial-branch=${integration}`);
        git(project, 'add', '.');
        git(project, 'commit', '-m', 'Plan');
        const noMain = runCheck(project);
        assert.equal(noMain.status, 0, noMain.stderr);
    });
});

// Two epics, the first resolved. The ticket statuses are the files' own; the
// maps are written by each test.
function syncFixture(maps: { main: string; first?: string }) {
    const root = mkdtempSync(join(tmpdir(), 'discfolio-sync-'));
    const ticket = (path: string, title: string, status: string) =>
        write(root, path, `# ${title}\n\n**Status:** ${status}\n`);
    write(root, '01-first/spec.md', '# 01: First\n\nStatus: resolved\n');
    ticket('01-first/issues/01-now.md', '01: Now', 'resolved');
    ticket('01-first/issues/02-later.md', '02: Later', 'needs-triage');
    ticket('01-first/issues/03-never.md', '03: Never', 'wontfix');
    ticket('01-first/issues/10-last.md', '10: Read a | b', 'claimed');
    write(root, '02-second/spec.md', '# 02: Second\n\nStatus: claimed\n');
    ticket('02-second/issues/01-open.md', '01: Open', 'ready-for-agent');
    write(
        root,
        '02-second/map.md',
        `# 02: Second map

1. [Open](./issues/01-open.md) - ready-for-agent
`,
    );
    write(root, 'map.md', maps.main);
    write(root, '01-first/map.md', maps.first ?? firstMap);
    return root;
}

const firstMap = `# 01: First map

| Ticket                            | Blocked by | Status       |
| --------------------------------- | ---------- | ------------ |
| [01: Now](./issues/01-now.md)     | None       | resolved     |
| [02: Later](./issues/02-later.md) | None       | needs-triage |
| [03: Never](./issues/03-never.md) | None       | wontfix      |
| [10: Last](./issues/10-last.md)   | None       | claimed      |
`;

const epicTable = `# Epic map

| Epic                            | Blocked by | Status   |
| ------------------------------- | ---------- | -------- |
| [01: First](01-first/spec.md)   |            | resolved |
| [02: Second](02-second/spec.md) | 01         | claimed  |
`;

const followUps = `
## Open follow-ups

| Issue                                            | Status       |
| ------------------------------------------------ | ------------ |
| [01/02: Later](01-first/issues/02-later.md)      | needs-triage |
| [01/10: Read a \\| b](01-first/issues/10-last.md) | claimed      |
`;

async function withSync(
    maps: Parameters<typeof syncFixture>[0],
    body: (root: string) => Promise<void>,
) {
    const root = syncFixture(maps);
    try {
        await body(root);
    } finally {
        rmSync(root, { recursive: true, force: true });
    }
}

test('syncing maps that match their files changes nothing', async () => {
    await withSync({ main: epicTable + followUps }, async (root) => {
        assert.deepEqual(await syncMaps(root), { changes: [], notes: [] });
        assert.equal(read(root, 'map.md'), epicTable + followUps);
        assert.equal(read(root, '01-first/map.md'), firstMap);
    });
});

test('the sync fixes stale cells in both kinds of map, realigns them and names each change', async () => {
    const main = epicTable
        .replace('| resolved |', '| ready-for-agent |')
        .concat(followUps);
    const first = firstMap.replace('| resolved     |', '| ready-for-agent |');
    await withSync({ main, first }, async (root) => {
        write(
            root,
            '02-second/map.md',
            '# 02: Second map\n\n1. [Open](./issues/01-open.md) - claimed\n',
        );
        const { changes, notes } = await syncMaps(root);
        assert.deepEqual(notes, []);
        assert.equal(changes.length, 3);
        assert.match(
            changes[0] ?? '',
            /map\.md: 01 ready-for-agent -> resolved$/,
        );
        assert.match(
            changes[1] ?? '',
            /01-first\/map\.md: 01\/01 ready-for-agent -> resolved$/,
        );
        assert.match(
            changes[2] ?? '',
            /02-second\/map\.md: 02\/01 claimed -> ready-for-agent$/,
        );
        assert.equal(read(root, 'map.md'), epicTable + followUps);
        assert.equal(read(root, '01-first/map.md'), firstMap);
        assert.match(read(root, '02-second/map.md'), / - ready-for-agent\n$/);
        assert.deepEqual(findMismatches(root), []);
        assert.deepEqual(await syncMaps(root), { changes: [], notes: [] });
    });
});

test('the sync rebuilds the follow-ups table from the open tickets of resolved epics', async () => {
    const main = `${epicTable}
## Open follow-ups

| Issue | Status |
| --- | --- |
| [02/01: Open](02-second/issues/01-open.md) | ready-for-agent |
| [01/10: Kept wording](01-first/issues/10-last.md) | needs-triage |
| [01/03: Never](01-first/issues/03-never.md) | needs-triage |
`;
    await withSync({ main }, async (root) => {
        const { changes, notes } = await syncMaps(root);
        assert.deepEqual(notes, []);
        assert.deepEqual(
            changes.map((change) => change.replace(/^.*map\.md: /u, '')),
            [
                'removed the follow-up row of 02/01 (epic 02 is claimed): | [02/01: Open](02-second/issues/01-open.md) | ready-for-agent |',
                '01/10 needs-triage -> claimed',
                'removed the follow-up row of 01/03 (wontfix): | [01/03: Never](01-first/issues/03-never.md) | needs-triage |',
                'added a follow-up row for 01/02 (needs-triage)',
            ],
        );
        assert.equal(
            read(root, 'map.md').split('## Open follow-ups\n')[1],
            `
| Issue                                             | Status       |
| ------------------------------------------------- | ------------ |
| [01/02: Later](01-first/issues/02-later.md)       | needs-triage |
| [01/10: Kept wording](01-first/issues/10-last.md) | claimed      |
`,
        );
        assert.deepEqual(findMismatches(root), []);
    });
});

test('the sync makes the follow-ups table when the map has none', async () => {
    for (const main of [epicTable, `${epicTable}\n## Open follow-ups\n`])
        await withSync({ main }, async (root) => {
            const { changes } = await syncMaps(root);
            assert.equal(changes.length, 2);
            assert.equal(read(root, 'map.md'), epicTable + followUps);
            assert.deepEqual(await syncMaps(root), { changes: [], notes: [] });
        });
});

test('rows out of ticket order are reordered, and the sync says so', async () => {
    const lines = followUps.trimEnd().split('\n');
    const swapped = [...lines.slice(0, -2), lines.at(-1), lines.at(-2)];
    const main = `${epicTable}${swapped.join('\n')}\n`;
    await withSync({ main }, async (root) => {
        const { changes } = await syncMaps(root);
        assert.equal(changes.length, 1);
        assert.match(changes[0] ?? '', /reordered/);
        assert.equal(read(root, 'map.md'), epicTable + followUps);
    });
});

test('rows that link no file are kept and named', async () => {
    const main = `${epicTable}| 03: No link                     |            | claimed  |
${followUps}| [01/09: Gone](01-first/issues/09-gone.md)        | needs-info   |
`;
    const first = `${firstMap}| [04: Gone](./issues/04-gone.md)   | None       | claimed      |
`;
    await withSync({ main, first }, async (root) => {
        const { changes, notes } = await syncMaps(root);
        assert.deepEqual(changes, []);
        assert.equal(notes.length, 3);
        assert.match(notes[0] ?? '', /03: No link/);
        assert.match(notes[1] ?? '', /01\/09: Gone/);
        assert.match(notes[2] ?? '', /01-first\/map\.md.*04: Gone/);
        assert.equal(read(root, 'map.md'), main);
        assert.equal(read(root, '01-first/map.md'), first);
    });
});

test('duplicate rows get the same status, are kept and are named', async () => {
    const row = '| [01: Now](./issues/01-now.md)     | None       |';
    const first = `${firstMap}${row} claimed      |\n`;
    const main = `${epicTable}${followUps}| [01/02: Later](01-first/issues/02-later.md)      | needs-info   |
`;
    await withSync({ main, first }, async (root) => {
        const { notes } = await syncMaps(root);
        assert.equal(notes.length, 2);
        assert.match(notes[0] ?? '', /2 rows for 01\/02/);
        assert.match(notes[1] ?? '', /01-first\/map\.md.*2 rows for 01\/01/);
        assert.equal(
            read(root, 'map.md').match(/02-later\.md\) +\| needs-triage/g)
                ?.length,
            2,
        );
        assert.equal(
            read(root, '01-first/map.md').match(/01-now\.md\) +\|.*resolved/g)
                ?.length,
            2,
        );
        assert.deepEqual((await syncMaps(root)).changes, []);
    });
});

test('a row lost from a map is named', async () => {
    const first = firstMap.replace(/^\| \[02.*\n/mu, '');
    const main = `${epicTable.replace(/^\| \[02.*\n/mu, '')}${followUps}`;
    await withSync({ main, first }, async (root) => {
        const { notes } = await syncMaps(root);
        assert.equal(notes.length, 2);
        assert.match(notes[0] ?? '', /no row for 02,/);
        assert.match(notes[1] ?? '', /01-first\/map\.md.*no row for 01\/02,/);
    });
});

test('a file without a known status leaves its rows as they are and is named', async () => {
    await withSync({ main: epicTable + followUps }, async (root) => {
        write(root, '01-first/issues/02-later.md', '# 02: Later\n');
        write(
            root,
            '01-first/issues/10-last.md',
            '# 10: Read a | b\n\n**Status:** done\n',
        );
        const { changes, notes } = await syncMaps(root);
        assert.deepEqual(changes, []);
        assert.equal(notes.length, 2);
        assert.match(notes[0] ?? '', /02-later\.md has no Status line/);
        assert.match(notes[1] ?? '', /10-last\.md .*"done"/);
        assert.equal(read(root, 'map.md'), epicTable + followUps);
    });
});

test('conflict markers in any map or ticket stop the sync before it writes', async () => {
    const main = epicTable.replace('| claimed  |', '| resolved |');
    for (const path of [
        'map.md',
        '01-first/map.md',
        '01-first/issues/01-now.md',
    ])
        await withSync({ main }, async (root) => {
            write(
                root,
                path,
                `${read(root, path)}\n<<<<<<< HEAD\na\n=======\nb\n>>>>>>> other\n`,
            );
            const before = read(root, 'map.md');
            await assert.rejects(syncMaps(root), (error: Error) => {
                assert.match(error.message, /conflict markers/);
                assert.ok(error.message.includes(path));
                return true;
            });
            assert.equal(read(root, 'map.md'), before);
        });
});

test('a mismatch the sync can fix names it, and a missing row does not', async () => {
    await withFixture({ ticket: 'resolved' }, (root) => {
        assert.match(findMismatches(root)[0] ?? '', /npm run status -- --sync/);
        write(root, '01-first/map.md', '# 01: First map\n');
        const [message = ''] = findMismatches(root);
        assert.match(message, /has no row/);
        assert.doesNotMatch(message, /--sync/);
    });
});

test('a new follow-up row has its status in the last of the columns', async () => {
    const main = `${epicTable}
## Open follow-ups

| Issue | Found by | Status |
| --- | --- | --- |
| [01/10: Last](01-first/issues/10-last.md) | review | claimed |
`;
    await withSync({ main }, async (root) => {
        await syncMaps(root);
        assert.match(
            read(root, 'map.md'),
            /02-later\.md\) +\| +\| needs-triage \|\n/u,
        );
        assert.deepEqual(findMismatches(root), []);
        assert.deepEqual(await syncMaps(root), { changes: [], notes: [] });
    });
});

test('a table whose Status is not the last column is named by the check and the sync', async () => {
    const first = `# 01: First map

| Ticket                            | Status       | Blocked by |
| --------------------------------- | ------------ | ---------- |
| [01: Now](./issues/01-now.md)     | claimed      | None       |
| [02: Later](./issues/02-later.md) | needs-triage | None       |
| [03: Never](./issues/03-never.md) | wontfix      | None       |
| [10: Last](./issues/10-last.md)   | claimed      | None       |
`;
    const swapped =
        /01-first\/map\.md: .*\| Ticket \| Status \| Blocked by \|/u;
    await withSync({ main: epicTable + followUps, first }, async (root) => {
        const { changes, notes } = await syncMaps(root);
        for (const messages of [findMismatches(root), notes]) {
            assert.equal(messages.length, 1, messages.join('\n'));
            assert.match(messages[0] ?? '', swapped);
            assert.match(messages[0] ?? '', /last column/u);
            assert.doesNotMatch(messages[0] ?? '', /--sync|no row/u);
        }
        assert.deepEqual(changes, []);

        const warnings: string[] = [];
        await setStatus(root, '01/01', 'ready-for-agent', (message) =>
            warnings.push(message),
        );
        assert.equal(read(root, '01-first/map.md'), first);
        assert.equal(warnings.length, 1);
        assert.match(warnings[0] ?? '', swapped);
    });
});

test('a follow-ups table whose Status is not the last column gets no second table', async () => {
    const main = `${epicTable}
## Open follow-ups

| Status       | Issue                                       |
| ------------ | ------------------------------------------- |
| needs-triage | [01/02: Later](01-first/issues/02-later.md) |
`;
    await withSync({ main }, async (root) => {
        const { changes, notes } = await syncMaps(root);
        assert.deepEqual(changes, []);
        for (const messages of [findMismatches(root), notes]) {
            assert.equal(messages.length, 1, messages.join('\n'));
            assert.match(messages[0] ?? '', /\| Status \| Issue \|/u);
        }
        assert.equal(read(root, 'map.md'), main);
    });
});

test('a table without a Status column is not read as statuses', async () => {
    const main = `# Epic map

| Epic                            | Why   |
| ------------------------------- | ----- |
| [02: Second](02-second/spec.md) | Later |
${epicTable.replace('# Epic map\n', '')}${followUps}`;
    await withSync({ main }, async (root) => {
        assert.deepEqual(findMismatches(root), []);
        assert.deepEqual(await syncMaps(root), { changes: [], notes: [] });
    });
});

test('a second follow-ups table left by a conflict is merged into the first', async () => {
    const table = followUps.replace('\n## Open follow-ups\n', '');
    const rows = table.trimEnd().split('\n');
    const one = [...rows.slice(0, 3), rows[3]].join('\n');
    const two = [...rows.slice(0, 3), rows[4]].join('\n');
    const main = `${epicTable}\n## Open follow-ups\n${one}\n${two}\n`;
    await withSync({ main }, async (root) => {
        const { changes, notes } = await syncMaps(root);
        assert.deepEqual(notes, []);
        assert.equal(changes.length, 1);
        assert.match(changes[0] ?? '', /second/u);
        assert.equal(read(root, 'map.md'), epicTable + followUps);
    });
});

test('follow-ups tables with different columns are kept and named', async () => {
    const main = `${epicTable}${followUps}
| Issue                                       | Found by | Status       |
| ------------------------------------------- | -------- | ------------ |
| [01/02: Later](01-first/issues/02-later.md) | review   | needs-triage |
`;
    await withSync({ main }, async (root) => {
        const { changes, notes } = await syncMaps(root);
        assert.deepEqual(changes, []);
        assert.equal(notes.length, 2);
        assert.match(notes[1] ?? '', /2 rows for 01\/02/u);
        assert.match(notes[0] ?? '', /\| Issue \| Found by \| Status \|/u);
        assert.equal(read(root, 'map.md'), main);
    });
});

test('the list has specs and tickets of both status forms in epic map order', async () => {
    const [first = '', second = ''] = epicTable.trimEnd().split('\n').slice(-2);
    const main = epicTable.replace(
        `${first}\n${second}`,
        `${second}\n${first}`,
    );
    await withSync({ main: main + followUps }, async (root) => {
        write(
            root,
            '01-first/issues/03-never.md',
            '# 03: Never\n\nStatus: ready-for-agent\n',
        );
        const listed = listByStatus(root, [
            'resolved',
            'claimed',
            'ready-for-agent',
        ]);
        assert.deepEqual(
            listed.map(({ number, status, title }) => [number, status, title]),
            [
                ['02', 'claimed', 'Second'],
                ['02/01', 'ready-for-agent', 'Open'],
                ['01', 'resolved', 'First'],
                ['01/01', 'resolved', 'Now'],
                ['01/03', 'ready-for-agent', 'Never'],
                ['01/10', 'claimed', 'Read a | b'],
            ],
        );
        assert.equal(listed[0]?.path, join(root, '02-second/spec.md'));
        assert.equal(
            listed[1]?.path,
            join(root, '02-second/issues/01-open.md'),
        );
    });
});

test('listing an unknown status, or none, is refused with the valid ones', async () => {
    await withFixture({}, (root) => {
        assert.throws(
            () => listByStatus(root, ['claimed', 'done']),
            /Unknown status "done".*needs-triage.*resolved/u,
        );
        assert.throws(() => listByStatus(root, []), /needs-triage.*resolved/u);
    });
});

test('the list command prints one line per item, and nothing without a match', () => {
    withProject('claimed', (project) => {
        const some = runStatus(project, '--list', 'needs-triage', 'claimed');
        assert.equal(some.status, 0, some.stderr);
        assert.equal(
            some.stdout,
            `01  claimed  First  docs/epics/01-first/spec.md
01/02  needs-triage  Later  docs/epics/01-first/issues/02-later.md
`,
        );
        const none = runStatus(project, '--list', 'wontfix');
        assert.deepEqual([none.status, none.stdout, none.stderr], [0, '', '']);
        const unknown = runStatus(project, '--list', 'done');
        assert.equal(unknown.status, 2);
        assert.match(unknown.stderr, /Unknown status "done"/u);
    });
});

// The sync fixture with a third epic, `03-third`, that has no row yet.
async function withNewEpic(body: (root: string) => Promise<void>) {
    await withSync({ main: epicTable + followUps }, async (root) => {
        write(
            root,
            '03-third/spec.md',
            '# 03: Third, with a much longer title | and a bar\n\nStatus: ready-for-agent\n',
        );
        await body(root);
    });
}

test('a new epic gets a row right after the named one, in a formatted table', async () => {
    await withNewEpic(async (root) => {
        assert.deepEqual(
            await addEpic(root, '03', { after: '01', blockedBy: ['2', '01'] }),
            [join(root, 'map.md')],
        );
        assert.equal(
            read(root, 'map.md'),
            `# Epic map

| Epic                                                                 | Blocked by | Status          |
| -------------------------------------------------------------------- | ---------- | --------------- |
| [01: First](01-first/spec.md)                                        |            | resolved        |
| [03: Third, with a much longer title \\| and a bar](03-third/spec.md) | 02, 01     | ready-for-agent |
| [02: Second](02-second/spec.md)                                      | 01         | claimed         |
${followUps}`,
        );
        assert.deepEqual(findMismatches(root), []);
        assert.deepEqual(await syncMaps(root), { changes: [], notes: [] });
    });
});

test('adding an epic is refused, and nothing is written, for each wrong input', async () => {
    await withNewEpic(async (root) => {
        write(root, '04-fourth/map.md', '# 04: Fourth map\n');
        write(root, '05-fifth/spec.md', '# 05: Fifth\n');
        const before = read(root, 'map.md');
        const refused = async (
            number: string,
            options: Parameters<typeof addEpic>[2],
            message: RegExp,
        ) => {
            await assert.rejects(addEpic(root, number, options), { message });
            assert.equal(read(root, 'map.md'), before);
        };
        await refused('09', { after: '01' }, /No epic 09/u);
        await refused('03/01', { after: '01' }, /Expected NN, got "03\/01"/u);
        await refused(
            '04',
            { after: '01' },
            /04-fourth\/spec\.md .*not exist/u,
        );
        await refused('05', { after: '01' }, /05-fifth\/spec\.md .*Status/u);
        await refused('03', { after: '09' }, /No epic 09/u);
        await refused('03', { after: '05' }, /no row for epic 05/u);
        await refused(
            '03',
            { after: '01', blockedBy: ['01', '09'] },
            /No epic 09/u,
        );
        await refused(
            '03',
            { after: '01', blockedBy: ['03'] },
            /03 cannot block itself/u,
        );
        await refused('02', { after: '01' }, /already has a row for epic 02/u);
    });
});

test('an epic is not added to a map with conflict markers or without the needed columns', async () => {
    await withNewEpic(async (root) => {
        const conflicted = `${epicTable}<<<<<<< HEAD\n=======\n>>>>>>> other\n`;
        write(root, 'map.md', conflicted);
        await assert.rejects(addEpic(root, '03', { after: '01' }), {
            message: /conflict markers/u,
        });
        assert.equal(read(root, 'map.md'), conflicted);

        const renamed = epicTable.replace('Blocked by', 'Waits for ');
        write(root, 'map.md', renamed);
        await assert.rejects(addEpic(root, '03', { after: '01' }), {
            message: /no "Blocked by" column/u,
        });
        assert.equal(read(root, 'map.md'), renamed);
    });
});

test("setting an epic's blockers changes only its row", async () => {
    await withSync({ main: epicTable + followUps }, async (root) => {
        const second = '| [02: Second](02-second/spec.md) | 01         |';
        assert.deepEqual(await setBlockers(root, '02', []), [
            join(root, 'map.md'),
        ]);
        assert.equal(
            read(root, 'map.md'),
            (epicTable + followUps).replace(
                second,
                '| [02: Second](02-second/spec.md) |            |',
            ),
        );
        await setBlockers(root, '2', ['1', '01']);
        assert.equal(read(root, 'map.md'), epicTable + followUps);
    });
});

test('setting blockers is refused, and nothing is written, for each wrong input', async () => {
    await withNewEpic(async (root) => {
        const refused = async (
            number: string,
            blockedBy: string[],
            message: RegExp,
        ) => {
            await assert.rejects(setBlockers(root, number, blockedBy), {
                message,
            });
            assert.equal(read(root, 'map.md'), epicTable + followUps);
        };
        await refused('02', ['01', '09'], /No epic 09/u);
        await refused('02', ['02'], /02 cannot block itself/u);
        await refused('09', ['01'], /No epic 09/u);
        await refused('01/01', ['02'], /Expected NN, got "01\/01"/u);
        await refused('03', ['01'], /no row for epic 03/u);
    });
});

// A map where 02 waits for 01, and 03 for 02 and 04. Epic 04 has no row yet.
async function withChain(body: (root: string) => Promise<void>) {
    const root = mkdtempSync(join(tmpdir(), 'discfolio-status-'));
    try {
        for (const name of ['01-a', '02-b', '03-c', '04-d'])
            write(root, `${name}/spec.md`, '# Epic\n\nStatus: needs-info\n');
        write(
            root,
            'map.md',
            `# Epic map

| Epic                 | Blocked by | Status     |
| -------------------- | ---------- | ---------- |
| [01: A](01-a/spec.md) |            | needs-info |
| [02: B](02-b/spec.md) | 01         | needs-info |
| [03: C](03-c/spec.md) | 02, 04     | needs-info |
`,
        );
        await body(root);
    } finally {
        rmSync(root, { recursive: true, force: true });
    }
}

test('blockers that lead back to the epic are refused with the cycle, and nothing is written', async () => {
    await withChain(async (root) => {
        const before = read(root, 'map.md');
        const refused = async (change: Promise<string[]>, cycle: string) => {
            await assert.rejects(change, (error: Error) => {
                assert.ok(error.message.endsWith(`: ${cycle}`), error.message);
                return true;
            });
            assert.equal(read(root, 'map.md'), before);
        };
        await refused(setBlockers(root, '01', ['02']), '01 → 02 → 01');
        await refused(setBlockers(root, '1', ['4', '3']), '01 → 03 → 02 → 01');
        await refused(
            addEpic(root, '04', { after: '03', blockedBy: ['01', '03'] }),
            '04 → 03 → 04',
        );
    });
});

test('blockers are accepted beside a cycle that does not include the epic', async () => {
    await withChain(async (root) => {
        const map = read(root, 'map.md');
        write(root, 'map.md', map.replace('|            |', '| 02         |'));
        await setBlockers(root, '03', ['01', '02']);
        assert.match(read(root, 'map.md'), /03-c\/spec\.md\) \| 01, 02 /u);
    });
});

test('the commands add an epic and set its blockers', () => {
    withProject('claimed', (project) => {
        write(
            project,
            'docs/epics/02-second/spec.md',
            '# 02: Second\n\nStatus: needs-info\n',
        );
        const row = () =>
            /^\| \[02: .*$/mu
                .exec(read(project, 'docs/epics/map.md'))?.[0]
                .replace(/ +/gu, ' ');
        const link = '[02: Second](02-second/spec.md)';
        const run = (...args: string[]) => {
            const result = runStatus(project, ...args);
            assert.equal(result.status, 0, result.stderr);
            assert.equal(result.stdout, 'updated docs/epics/map.md\n');
        };
        run('--add-epic', '02', '--after', '01', '--blocked-by', '01');
        assert.equal(row(), `| ${link} | 01 | needs-info |`);
        run('02', '--blocked-by', 'none');
        assert.equal(row(), `| ${link} | | needs-info |`);
        run('02', '--blocked-by', '01,01');
        assert.equal(row(), `| ${link} | 01 | needs-info |`);

        for (const args of [
            ['--add-epic', '02'],
            ['02', '--blocked-by', ''],
            ['02', 'claimed', '--blocked-by', '01'],
            ['02', 'claimed', '--after', '01'],
        ]) {
            const wrong = runStatus(project, ...args);
            assert.equal(wrong.status, 2, args.join(' '));
            assert.equal(wrong.stdout, '');
        }
        assert.equal(row(), `| ${link} | 01 | needs-info |`);
    });
});

const decisions = `# 01: First map

## Decisions-so-far

- The [spec](./spec.md) defines the scope, and this line goes on
  over a second one.

## Issue order
`;

const decisionsMap = firstMap.replace('# 01: First map\n', decisions);

test('resolving with a note adds it at the end of the decisions, in a formatted map', async () => {
    const maps = { main: epicTable + followUps, first: decisionsMap };
    await withSync(maps, async (root) => {
        const changed = await setStatusWithNote(
            root,
            '01/02',
            'resolved',
            ' Later is\nnow, see `npm run status`. ',
        );
        assert.deepEqual(changed, [
            join(root, '01-first/issues/02-later.md'),
            join(root, '01-first/map.md'),
            join(root, 'map.md'),
        ]);
        assert.equal(
            read(root, '01-first/map.md'),
            `# 01: First map

## Decisions-so-far

- The [spec](./spec.md) defines the scope, and this line goes on
  over a second one.
- [02](./issues/02-later.md): Later is now, see \`npm run status\`.

## Issue order

| Ticket                            | Blocked by | Status   |
| --------------------------------- | ---------- | -------- |
| [01: Now](./issues/01-now.md)     | None       | resolved |
| [02: Later](./issues/02-later.md) | None       | resolved |
| [03: Never](./issues/03-never.md) | None       | wontfix  |
| [10: Last](./issues/10-last.md)   | None       | claimed  |
`,
        );
        assert.deepEqual(findMismatches(root), []);
    });
});

test('the first decision goes into an empty section, or below its text', async () => {
    const item = '- [02](./issues/02-later.md): Done.';
    for (const [section, expected] of [
        ['## Decisions-so-far\n', `## Decisions-so-far\n\n${item}\n`],
        [
            '## Decisions-so-far\n\nNone yet.\n\n## Notes\n',
            `## Decisions-so-far\n\nNone yet.\n\n${item}\n\n## Notes\n`,
        ],
    ] as const) {
        const maps = {
            main: epicTable + followUps,
            first: `${firstMap}\n${section}`,
        };
        await withSync(maps, async (root) => {
            await setStatusWithNote(root, '01/02', 'resolved', 'Done.');
            const map = read(root, '01-first/map.md');
            assert.equal(map.slice(map.indexOf('## Dec')), expected);
        });
    }
});

test('a note for a ticket without a map row returns the changed map too', async () => {
    const first = decisionsMap.replace(/^\| \[02: .*\n/mu, '');
    assert.notEqual(first, decisionsMap);
    await withSync({ main: epicTable + followUps, first }, async (root) => {
        const warnings: string[] = [];
        const changed = await setStatusWithNote(
            root,
            '01/02',
            'resolved',
            'Done.',
            (message) => warnings.push(message),
        );
        assert.deepEqual(changed.toSorted(), [
            join(root, '01-first/issues/02-later.md'),
            join(root, '01-first/map.md'),
            join(root, 'map.md'),
        ]);
        assert.equal(warnings.length, 1);
        assert.match(warnings[0] ?? '', /no row for ticket 01\/02/u);
    });
});

test('a second note replaces the decision with its continuation lines, in place', async () => {
    const first = decisionsMap.replace(
        '\n## Issue order',
        `- [02](./issues/02-later.md): Old decision that goes on
  over a second line.

    - And a nested point.

  And a second paragraph.
- [03](./issues/03-never.md): Kept, see [02](./issues/02-later.md): there.
  Kept too.

## Issue order`,
    );
    assert.notEqual(first, decisionsMap);
    await withSync({ main: epicTable + followUps, first }, async (root) => {
        const decided = () => {
            const map = read(root, '01-first/map.md');
            const start = map.indexOf('- [02](');
            return map
                .slice(start, map.indexOf('## Issue order'))
                .replace(/\n+/gu, '\n');
        };
        for (const note of ['New.', 'Newer.']) {
            await setStatusWithNote(root, '01/02', 'resolved', note);
            assert.equal(
                decided(),
                `- [02](./issues/02-later.md): ${note}
- [03](./issues/03-never.md): Kept, see [02](./issues/02-later.md): there.
  Kept too.
`,
            );
        }
    });
});

test('a note can be given again after writing the status failed', async () => {
    const maps = { main: epicTable + followUps, first: decisionsMap };
    await withSync(maps, async (root) => {
        const ticket = join(root, '01-first/issues/02-later.md');
        const resolveIt = () =>
            setStatusWithNote(root, '01/02', 'resolved', 'Done.');
        const decisionLines = () =>
            read(root, '01-first/map.md')
                .split('\n')
                .filter((line) => line.startsWith('- [02]('));
        chmodSync(ticket, 0o444);
        try {
            await assert.rejects(resolveIt());
        } finally {
            chmodSync(ticket, 0o644);
        }
        // The half-done state that the retry starts from.
        assert.equal(decisionLines().length, 1);
        assert.doesNotMatch(readFileSync(ticket, 'utf8'), /resolved/u);

        await resolveIt();
        assert.deepEqual(decisionLines(), [
            '- [02](./issues/02-later.md): Done.',
        ]);
        assert.match(readFileSync(ticket, 'utf8'), /resolved/u);
        assert.deepEqual(findMismatches(root), []);
    });
});

test('a note is refused, and nothing is written, for each wrong input', async () => {
    const maps = { main: epicTable + followUps, first: decisionsMap };
    await withSync(maps, async (root) => {
        const files = [
            'map.md',
            '01-first/map.md',
            '01-first/spec.md',
            '01-first/issues/02-later.md',
            '02-second/map.md',
            '02-second/issues/01-open.md',
        ];
        const refused = async (
            reference: string,
            status: string,
            note: string,
            message: RegExp,
        ) => {
            const before = files.map((path) => read(root, path));
            await assert.rejects(
                setStatusWithNote(root, reference, status, note),
                { message },
            );
            assert.deepEqual(
                files.map((path) => read(root, path)),
                before,
            );
        };
        await refused('01', 'resolved', 'Done.', /ticket, NN\/MM, got "01"/u);
        await refused('01/02', 'claimed', 'Done.', /only .*resolved/u);
        await refused('01/02', 'wontfix', 'Done.', /only .*resolved/u);
        await refused('01/02', 'resolved', ' \n', /note is empty/u);
        await refused('01/09', 'resolved', 'Done.', /No ticket 01\/09/u);
        await refused(
            '02/01',
            'resolved',
            'Done.',
            /02-second\/map\.md has no "Decisions-so-far" section/u,
        );
        write(
            root,
            '01-first/map.md',
            `${decisionsMap}<<<<<<< HEAD\n=======\n>>>>>>> other\n`,
        );
        await refused('01/02', 'resolved', 'Done.', /conflict markers/u);
        write(root, '01-first/map.md', decisionsMap);
        write(
            root,
            'map.md',
            `${maps.main}<<<<<<< HEAD\n=======\n>>>>>>> other\n`,
        );
        await refused('01/02', 'resolved', 'Done.', /conflict markers/u);
        rmSync(join(root, '01-first/map.md'));
        files.splice(1, 1);
        await refused('01/02', 'resolved', 'Done.', /map\.md does not exist/u);
    });
});

test('the command records the note of a resolved ticket', () => {
    withProject('claimed', (project) => {
        const map = 'docs/epics/01-first/map.md';
        write(
            project,
            map,
            `${read(project, map)}\n## Decisions-so-far\n\n- One.\n`,
        );
        const noted = ['01/01', 'resolved', '--note', 'Two, "quoted".'];
        const result = runStatus(project, ...noted);
        assert.equal(result.status, 0, result.stderr);
        assert.match(
            read(project, map),
            /- One\.\n- \[01\]\(\.\/issues\/01-now\.md\): Two, "quoted"\.\n$/u,
        );
        const empty = runStatus(project, '01/02', 'resolved', '--note', '');
        assert.equal(empty.status, 2);
        assert.match(empty.stderr, /note is empty/u);
    });
});
