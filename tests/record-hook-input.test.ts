import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
    mkdtempSync,
    readdirSync,
    readFileSync,
    rmSync,
    writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test, type TestContext } from 'node:test';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(
    new URL('../scripts/record-hook-input.mjs', import.meta.url),
);
const { recorderSettings, recordingReport } = (await import(
    new URL('../scripts/record-hook-input.mjs', import.meta.url).href
)) as typeof import('../scripts/record-hook-input.mjs');

function tempDir(t: TestContext) {
    const dir = mkdtempSync(join(tmpdir(), 'record-hooks-'));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    return dir;
}

/** Runs the recorder as Claude Code runs a hook. */
const record = (dir: string, input: string) =>
    spawnSync(process.execPath, [script, '--record', dir], {
        input,
        encoding: 'utf8',
        windowsHide: true,
    });

test('the recorder keeps the hook input unchanged and answers nothing', (t) => {
    const dir = tempDir(t);
    const raw =
        '{ "hook_event_name":"SessionEnd",  "reason":"clear", "x":"é" }\n';
    const run = record(dir, raw);
    assert.deepEqual([run.status, run.stdout, run.stderr], [0, '', '']);
    const [file, ...others] = readdirSync(dir);
    assert.deepEqual(others, []);
    assert.match(file!, /-SessionEnd\.clear\.json$/);
    assert.equal(readFileSync(join(dir, file!), 'utf8'), raw);
});

test('the recorder never fails the hook', (t) => {
    const dir = tempDir(t);
    const broken = record(dir, 'not json');
    assert.deepEqual([broken.status, broken.stdout], [0, '']);
    assert.equal(
        readFileSync(join(dir, readdirSync(dir)[0]!), 'utf8'),
        'not json',
    );

    const file = join(dir, 'a-file');
    writeFileSync(file, '');
    const unwritable = record(join(file, 'below'), '{}');
    assert.deepEqual([unwritable.status, unwritable.stdout], [0, '']);
});

test('the recorder is wired to every event and matcher of the project settings', () => {
    const project = JSON.parse(
        readFileSync(
            new URL('../.claude/settings.json', import.meta.url),
            'utf8',
        ),
    );
    const { hooks } = recorderSettings(project, 'C:\\some folder\\run');
    const wiring = (all: Record<string, { matcher?: string }[]>) =>
        Object.entries(all).map(([event, groups]) => [
            event,
            groups.map((group) => group.matcher),
        ]);
    assert.deepEqual(wiring(hooks), wiring(project.hooks));
    for (const group of Object.values(hooks).flat()) {
        assert.equal(group.hooks.length, 1);
        assert.match(
            group.hooks[0]!.command,
            /^node ".*\/record-hook-input\.mjs" --record "C:\/some folder\/run"$/,
        );
    }
});

test('the report names what is recorded and what is missing', (t) => {
    const dir = tempDir(t);
    const send = (input: object) => record(dir, JSON.stringify(input));
    send({
        hook_event_name: 'Notification',
        notification_type: 'permission_prompt',
    });
    send({ hook_event_name: 'PreToolUse', tool_name: 'AskUserQuestion' });
    send({ hook_event_name: 'SessionEnd', reason: 'clear' });
    send({ hook_event_name: 'SessionStart', source: 'startup' });

    const partial = recordingReport(dir);
    assert.equal(partial.complete, false);
    assert.match(partial.text, /recorded +permission prompt/);
    assert.match(partial.text, /recorded +session end from \/clear/);
    assert.match(partial.text, /MISSING +session start from \/clear/);
    assert.match(partial.text, /MISSING +session end from \/exit/);

    send({ hook_event_name: 'SessionStart', source: 'clear' });
    send({ hook_event_name: 'SessionEnd', reason: 'prompt_input_exit' });
    const full = recordingReport(dir);
    assert.equal(full.complete, true);
    assert.doesNotMatch(full.text, /MISSING/);
});
