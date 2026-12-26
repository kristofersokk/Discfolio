import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import {
    existsSync,
    mkdtempSync,
    readFileSync,
    realpathSync,
    rmSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const { reasonFor } = (await import(
    new URL('../scripts/attention-signal.mjs', import.meta.url).href
)) as typeof import('../scripts/attention-signal.mjs');

const root = new URL('../', import.meta.url);
const guardScript = fileURLToPath(
    new URL('../scripts/branch-guard.mjs', import.meta.url),
);

type HookInput = Record<string, any>;
const fixture = (name: string): HookInput =>
    JSON.parse(
        readFileSync(
            new URL(`fixtures/hook-input/${name}.json`, import.meta.url),
            'utf8',
        ),
    );

/** Every `<Event>.<matcher>` the settings wire a hook to. */
function settingsHooks(): string[] {
    const settings = JSON.parse(
        readFileSync(new URL('.claude/settings.json', root), 'utf8'),
    );
    const names: string[] = [];
    for (const [event, groups] of Object.entries<any[]>(settings.hooks)) {
        for (const group of groups) {
            const matchers: string[] = group.matcher
                ? group.matcher.split('|')
                : [''];
            for (const matcher of matchers)
                names.push(matcher ? `${event}.${matcher}` : event);
        }
    }
    return names;
}

test('every hook event and matcher in the settings has a recorded fixture', () => {
    const names = settingsHooks();
    assert.ok(names.length >= 7, names.join(', '));
    for (const name of names) {
        const file = new URL(
            `fixtures/hook-input/${name}.json`,
            import.meta.url,
        );
        assert.ok(existsSync(file), `missing fixture ${name}.json`);
        const input = fixture(name);
        assert.equal(input.hook_event_name, name.split('.')[0], name);
        assert.ok(
            !JSON.stringify(input).match(/krist/i),
            `${name} has a username`,
        );
    }
});

test('the settings wire the attention signal to every event it handles', () => {
    const settings = JSON.parse(
        readFileSync(new URL('.claude/settings.json', root), 'utf8'),
    );
    const wired = Object.entries<any[]>(settings.hooks).flatMap(
        ([event, groups]) =>
            groups.flatMap((group) =>
                group.hooks
                    .map((hook: { command: string }) =>
                        /attention-signal\.mjs"(.*)$/.exec(hook.command),
                    )
                    .filter(Boolean)
                    .map(
                        (found: RegExpExecArray) =>
                            `${event}(${group.matcher ?? ''})${found[1]}`,
                    ),
            ),
    );
    assert.deepEqual(wired.sort(), [
        'Notification(permission_prompt)',
        'PreToolUse(AskUserQuestion)',
        'PreToolUse(Bash|PowerShell)',
        'SessionEnd() --reset',
        'SessionStart(startup|clear) --reset',
        'Stop()',
    ]);
});

test('attention signal reads the reason from each fixture it is wired to', () => {
    assert.equal(
        reasonFor(fixture('Notification.permission_prompt')),
        'Claude needs your permission to use Bash',
    );
    assert.equal(
        reasonFor(fixture('PreToolUse.AskUserQuestion')),
        'Claude has a question for you',
    );
    // The recorded Stop message asks nothing of the user under "Needed from you".
    assert.equal(reasonFor(fixture('Stop')), null);
    const stop = fixture('Stop');
    stop.last_assistant_message =
        'Done.\n\n## Needed from you\n\n- Pick a colour';
    assert.equal(reasonFor(stop), 'Pick a colour');
});

function guard(input: HookInput) {
    return spawnSync('node', [guardScript], {
        input: JSON.stringify(input),
        encoding: 'utf8',
        windowsHide: true,
    });
}

test('branch guard reads the command and folder from the Bash and PowerShell fixtures', () => {
    const dir = realpathSync(mkdtempSync(join(tmpdir(), 'guard-fixture-')));
    try {
        execFileSync('git', ['init', '-q'], { cwd: dir, windowsHide: true });
        for (const name of ['PreToolUse.Bash', 'PreToolUse.PowerShell']) {
            const harmless = guard({ ...fixture(name), cwd: dir });
            assert.equal(harmless.status, 0, `${name}: ${harmless.stderr}`);

            const input = fixture(name);
            input.cwd = dir;
            input.tool_input.command = 'git checkout -b other';
            const blocked = guard(input);
            assert.equal(blocked.status, 2, name);
            assert.match(blocked.stderr, /worktree/, name);
        }
    } finally {
        rmSync(dir, { recursive: true, force: true });
    }
});
