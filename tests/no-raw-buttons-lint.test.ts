import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { after, test } from 'node:test';

const root = resolve('.');
const dir = mkdtempSync(join(tmpdir(), 'raw-buttons-'));
after(() => rmSync(dir, { recursive: true, force: true }));

writeFileSync(
    join(dir, '.oxlintrc.json'),
    JSON.stringify({
        jsPlugins: [join(root, 'scripts/lint/discfolio-plugin.mjs')],
        rules: { 'discfolio/no-raw-buttons': 'error' },
    }),
);

// Lints one fixture file at `path` (relative to the fixture root) and returns
// whether lint failed.
function lintFails(path: string, source: string): boolean {
    const file = join(dir, path);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, source);
    const result = spawnSync(
        process.execPath,
        [
            join(root, 'node_modules/oxlint/bin/oxlint'),
            '-c',
            join(dir, '.oxlintrc.json'),
            '--deny-warnings',
            file,
        ],
        { encoding: 'utf8', cwd: dir, windowsHide: true },
    );
    return result.status !== 0;
}

const page = 'src/app/page.tsx';

test('a raw button element fails outside the shared components', () => {
    assert.equal(
        lintFails(page, 'export const A = () => <button>Go</button>;'),
        true,
    );
});

test('a button class fails outside the shared components', () => {
    for (const className of [
        'button',
        'secondary-button',
        'toast-dismiss',
        'x button y',
    ]) {
        assert.equal(
            lintFails(
                page,
                `export const A = () => <a className="${className}">Go</a>;`,
            ),
            true,
            className,
        );
    }
    assert.equal(
        lintFails(
            page,
            'export const A = ({ c }) => <a className={`${c} button`}>Go</a>;',
        ),
        true,
    );
    assert.equal(
        lintFails(
            page,
            "export const A = ({ c }) => <a className={c ? 'button' : ''}>Go</a>;",
        ),
        true,
    );
});

test('the shared components folders may use raw buttons and button classes', () => {
    const source =
        'export const A = () => <button className="button">Go</button>;';
    assert.equal(lintFails('src/components/atoms/button.tsx', source), false);
    assert.equal(lintFails('src/components/molecules/x.tsx', source), false);
});

test('other markup and similar class names pass', () => {
    assert.equal(
        lintFails(
            page,
            'export const A = () => <div className="button-pending-content buttons release-row-skeleton-button"><span>Go</span></div>;',
        ),
        false,
    );
});

test('a button class inside cn, clsx or cva fails', () => {
    for (const value of [
        "cn('button', c && 'x')",
        "clsx(c && 'secondary-button')",
        "cn(['x', 'button'])",
        'clsx({ button: c })',
        "clsx({ 'toast-dismiss': c })",
    ]) {
        assert.equal(
            lintFails(
                page,
                `export const A = ({ c }) => <a className={${value}}>Go</a>;`,
            ),
            true,
            value,
        );
    }
    assert.equal(
        lintFails(
            page,
            "import { cva } from 'class-variance-authority';\nconst v = cva('button');\nexport const A = () => <a className={v()}>Go</a>;",
        ),
        true,
        'cva',
    );
    assert.equal(
        lintFails(
            page,
            "export const A = ({ c }) => <a className={cn('buttons', { 'x-button': c })}>Go</a>;",
        ),
        false,
    );
});

test('a Base UI trigger or close without a render prop fails', () => {
    for (const element of [
        '<Dialog.Close className="rounded border">Close</Dialog.Close>',
        '<Menu.Trigger>⋯</Menu.Trigger>',
        '<Popover.Trigger />',
    ]) {
        assert.equal(
            lintFails(page, `export const A = () => ${element};`),
            true,
            element,
        );
    }
    assert.equal(
        lintFails(
            page,
            'export const A = () => <Dialog.Close render={<Button variant="outline" />}>Close</Dialog.Close>;',
        ),
        false,
    );
    assert.equal(
        lintFails(
            'src/components/atoms/dialog.tsx',
            'export const A = () => <Dialog.Close>Close</Dialog.Close>;',
        ),
        false,
    );
});

test('importing the Base UI button outside the shared components fails', () => {
    const source =
        "import { Button } from '@base-ui/react/button';\nexport const A = () => <Button>Go</Button>;";
    assert.equal(lintFails(page, source), true);
    assert.equal(lintFails('src/components/atoms/button.tsx', source), false);
});

test('an element with role button fails outside the shared components', () => {
    for (const element of [
        "<div role='button'>Go</div>",
        "<span role={'button'}>Go</span>",
        '<a role={`button`}>Go</a>',
        "<li role={c ? 'button' : undefined}>Go</li>",
        "<Link role='button'>Go</Link>",
    ]) {
        const props = element.includes('c ?') ? '{ c }' : '';
        const source = `export const A = (${props}) => ${element};`;
        assert.equal(lintFails(page, source), true, element);
        assert.equal(
            lintFails('src/components/atoms/x.tsx', source),
            false,
            element,
        );
    }
    assert.equal(
        lintFails(page, "export const A = () => <div role='group' />;"),
        false,
    );
});

test('a submit or button input fails outside the shared components', () => {
    for (const element of [
        "<input type='submit' />",
        "<input type='button' value='Go' />",
        "<input type={'submit'} />",
        '<input type={`button`} />',
        "<input type={c ? 'submit' : 'text'} />",
    ]) {
        const props = element.includes('c ?') ? '{ c }' : '';
        const source = `export const A = (${props}) => ${element};`;
        assert.equal(lintFails(page, source), true, element);
        assert.equal(
            lintFails('src/components/atoms/x.tsx', source),
            false,
            element,
        );
    }
    for (const element of [
        "<input type='checkbox' />",
        '<input />',
        "<Button type='submit'>Go</Button>",
    ]) {
        assert.equal(
            lintFails(page, `export const A = () => ${element};`),
            false,
            element,
        );
    }
});
