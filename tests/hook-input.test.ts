import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import {
    existsSync,
    mkdtempSync,
    readdirSync,
    readFileSync,
    realpathSync,
    rmSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const { reasonFor, runHook } = (await import(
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
    }
});

test('the fixtures hold placeholders instead of personal values', () => {
    const folder = new URL('fixtures/hook-input/', import.meta.url);
    for (const file of readdirSync(folder)) {
        const text = readFileSync(new URL(file, folder), 'utf8');
        const personal = [
            /krist/i,
            /Users[\\/]+(?!<user>)\w+/,
            /\b(?!0{8}-)[\da-f]{8}-[\da-f]{4}-/i,
            /toolu_(?!0+\b)\w+/,
            /"agent_id": "(?!a0+")/,
            /claude\\+s\\+\d/,
        ].filter((pattern) => pattern.test(text));
        assert.deepEqual(personal, [], file);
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
        'Claude needs your permission',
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

test('the recorded PowerShell call, startup and /exit change alerts for their chat', () => {
    const dir = mkdtempSync(join(tmpdir(), 'reset-fixture-'));
    try {
        const run = (input: HookInput, command?: string) =>
            runHook({
                command,
                raw: JSON.stringify(input),
                env: {},
                flag: join(dir, 'alert-mode-on'),
            });
        for (const name of ['SessionStart.startup', 'SessionEnd']) {
            const reset = fixture(name);
            const prompt = {
                ...fixture('Notification.permission_prompt'),
                session_id: reset.session_id,
            };
            const shell = {
                ...fixture('PreToolUse.PowerShell'),
                session_id: reset.session_id,
            };
            const turnOn: HookInput = structuredClone(shell);
            turnOn.tool_input.command = 'npm run alerts -- on';

            run(shell);
            assert.equal(run(prompt), null, name);
            run(turnOn);
            assert.notEqual(run(prompt), null, name);
            run(reset, '--reset');
            assert.equal(run(prompt), null, name);
        }
    } finally {
        rmSync(dir, { recursive: true, force: true });
    }
});

test('a recorded /clear turns alerts off for the chat, which goes on under a new id', () => {
    const dir = mkdtempSync(join(tmpdir(), 'clear-fixture-'));
    try {
        const run = (input: HookInput, command?: string) =>
            runHook({
                command,
                raw: JSON.stringify(input),
                env: {},
                flag: join(dir, 'alert-mode-on'),
            });
        const turnOn = fixture('PreToolUse.Bash');
        turnOn.tool_input.command = 'npm run alerts -- on';
        const prompt = fixture('Notification.permission_prompt');
        const ended = fixture('SessionEnd.clear');
        const started = fixture('SessionStart.clear');
        assert.equal(ended.session_id, turnOn.session_id);
        assert.notEqual(started.session_id, ended.session_id);

        run(turnOn);
        assert.notEqual(run(prompt), null);
        run(ended, '--reset');
        assert.equal(run(prompt), null);
        run(started, '--reset');
        assert.equal(run({ ...prompt, session_id: started.session_id }), null);
    } finally {
        rmSync(dir, { recursive: true, force: true });
    }
});

function guard(input: HookInput, projectDir?: string) {
    return spawnSync('node', [guardScript], {
        env: { ...process.env, CLAUDE_PROJECT_DIR: projectDir },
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

test('branch guard stops only the main session from moving into a worktree', () => {
    const dir = realpathSync(mkdtempSync(join(tmpdir(), 'guard-drift-')));
    try {
        const command = 'cd .claude/worktrees/w1 && git status';
        const { agent_id, agent_type } = fixture('PreToolUse.Bash.subagent');
        assert.ok(agent_id && agent_type);
        for (const name of ['PreToolUse.Bash', 'PreToolUse.PowerShell']) {
            const input = fixture(name);
            assert.equal(input.agent_id, undefined, name);
            input.cwd = dir;
            input.tool_input.command = command;
            const refused = guard(input, dir);
            assert.equal(refused.status, 2, name);
            assert.match(refused.stderr, /git -C <path>/, name);

            const subagent = { ...input, agent_id, agent_type };
            assert.equal(guard(subagent, dir).status, 0, name);
            const background = structuredClone(input);
            background.tool_input.run_in_background = true;
            assert.equal(guard(background, dir).status, 0, name);
            const startedThere = join(dir, '.claude', 'worktrees', 'w1');
            assert.equal(guard(input, startedThere).status, 0, name);
            assert.equal(guard(input).status, 0, name);
        }
        const recorded = fixture('PreToolUse.Bash.subagent');
        recorded.cwd = dir;
        recorded.tool_input.command = command;
        assert.equal(guard(recorded, dir).status, 0);
    } finally {
        rmSync(dir, { recursive: true, force: true });
    }
});
