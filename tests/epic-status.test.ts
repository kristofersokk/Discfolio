import assert from 'node:assert/strict';
import {
    mkdirSync,
    mkdtempSync,
    readFileSync,
    rmSync,
    writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

const { findMismatches, setStatus } = (await import(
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

function withFixture(
    overrides: Parameters<typeof fixture>[0],
    body: (root: string) => void,
) {
    const root = fixture(overrides);
    try {
        body(root);
    } finally {
        rmSync(root, { recursive: true, force: true });
    }
}

test('matching statuses pass', () => {
    withFixture({ epic: 'claimed' }, (root) => {
        assert.deepEqual(findMismatches(root), []);
    });
});

test('a ticket that differs from its epic map is named with both files', () => {
    withFixture({ ticket: 'resolved' }, (root) => {
        const [message = '', ...rest] = findMismatches(root);
        assert.equal(rest.length, 0);
        assert.match(message, /01-now\.md says resolved/);
        assert.match(message, /01-first\/map\.md says ready-for-agent/);
    });
});

test('an epic that differs from the main map is named with both files', () => {
    withFixture({ epic: 'resolved' }, (root) => {
        const [message = '', ...rest] = findMismatches(root);
        assert.equal(rest.length, 0);
        assert.match(message, /01-first\/spec\.md says claimed/);
        assert.match(message, /map\.md says resolved/);
    });
});

test('an open follow-up that differs from its issue is reported', () => {
    withFixture({ followUp: 'wontfix' }, (root) => {
        const [message = '', ...rest] = findMismatches(root);
        assert.equal(rest.length, 0);
        assert.match(message, /02-later\.md says needs-triage/);
        assert.match(message, /map\.md says wontfix/);
    });
});

test('setting a ticket status updates the issue, the epic map and the follow-up row', () => {
    withFixture({}, (root) => {
        const changed = setStatus(root, '01/02', 'ready-for-agent');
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

test('a longer status widens the column so the table stays aligned', () => {
    withFixture({}, (root) => {
        setStatus(root, '01', 'ready-for-agent');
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

test('setting an epic status updates the spec and the main map', () => {
    withFixture({}, (root) => {
        setStatus(root, '01/01', 'resolved');
        setStatus(root, '01', 'resolved');
        assert.match(read(root, '01-first/spec.md'), /^Status: resolved$/m);
        assert.match(read(root, 'map.md'), /\| resolved\s+\|\n\n## Open/);
        assert.deepEqual(findMismatches(root), []);
    });
});

test('an unknown status is refused and nothing changes', () => {
    withFixture({}, (root) => {
        assert.throws(
            () => setStatus(root, '01/01', 'done'),
            /Unknown status "done"/,
        );
        assert.deepEqual(findMismatches(root), []);
        assert.match(
            read(root, '01-first/issues/01-now.md'),
            /ready-for-agent/,
        );
    });
});

test('an unknown ticket or epic is refused', () => {
    withFixture({}, (root) => {
        assert.throws(
            () => setStatus(root, '01/09', 'resolved'),
            /No ticket 01\/09/,
        );
        assert.throws(() => setStatus(root, '09', 'resolved'), /No epic 09/);
        assert.throws(() => setStatus(root, 'abc', 'resolved'), /Expected NN/);
    });
});

test('resolving a ticket removes its open follow-up row', () => {
    withFixture({}, (root) => {
        setStatus(root, '01/02', 'resolved');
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

test('a missing map row is reported as a warning', () => {
    withFixture({}, (root) => {
        write(root, '01-first/map.md', '# 01: First map\n');
        write(root, 'map.md', '# Epic map\n');
        const warnings: string[] = [];
        const changed = setStatus(root, '01/01', 'claimed', (message) =>
            warnings.push(message),
        );
        assert.equal(changed.length, 1);
        assert.equal(warnings.length, 1);
        assert.match(
            warnings[0] ?? '',
            /01-first\/map\.md has no row for ticket 01\/01/,
        );
        setStatus(root, '01', 'resolved', (message) => warnings.push(message));
        assert.match(warnings[1] ?? '', /map\.md has no row for epic 01/);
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

test('an open ticket in a resolved epic without a follow-up row is named', () => {
    withFixture({}, (root) => {
        resolvedWithoutFollowUp(root);
        const [message = '', ...rest] = findMismatches(root);
        assert.equal(rest.length, 0);
        assert.match(message, /01\/02/);
        assert.match(message, /Open follow-ups/);
    });
});

test('a resolved epic whose open ticket has a follow-up row passes', () => {
    withFixture({ epic: 'resolved' }, (root) => {
        setStatus(root, '01/01', 'resolved');
        write(root, '01-first/spec.md', '# 01: First\n\nStatus: resolved\n');
        assert.deepEqual(findMismatches(root), []);
    });
});

test('an open ticket in an unresolved epic needs no follow-up row', () => {
    withFixture({}, (root) => {
        const main = read(root, 'map.md').replace(/^\| \[01\/02.*\n/mu, '');
        write(root, 'map.md', main);
        assert.deepEqual(findMismatches(root), []);
    });
});
