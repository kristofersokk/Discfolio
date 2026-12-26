import assert from 'node:assert/strict';
import { test } from 'node:test';

const { checkCommand } = (await import(
    new URL('../scripts/full-check-guard.mjs', import.meta.url).href
)) as typeof import('../scripts/full-check-guard.mjs');

const blocked = (command: string, tool = 'Bash') =>
    checkCommand(command, { tool }).blocked;

test('blocks a foreground full check, naming the background run', () => {
    const result = checkCommand('npm run check');
    assert.equal(result.blocked, true);
    assert.match(result.reason ?? '', /run_in_background/);
    assert.match(result.reason ?? '', /conventions\/always\.md/);
});

test('allows the full check in the background', () => {
    assert.equal(
        checkCommand('npm run check', { background: true }).blocked,
        false,
    );
});

test('allows the other levels and named checks', () => {
    for (const command of [
        'npm run check:quick',
        'npm run check:normal',
        'npm run check -- lint',
        'npm run check -- lint test',
        'npm run --silent check -- typecheck 2>&1',
        'npm run check -- --quick',
        'node scripts/check.mjs --normal',
        'node scripts/check.mjs lint',
        'npm run checkout',
        'npm test',
        'npm ci && npm run lint',
    ]) {
        assert.equal(blocked(command), false, command);
    }
});

test('blocks equivalent, chained and wrapped spellings', () => {
    for (const command of [
        'npm run --silent check',
        'npm run check --silent',
        'npm --silent run check',
        'npm --prefix /repo run check',
        'npm --prefix "C:\\Users\\a b\\repo" run check',
        'npm -C /repo run-script check',
        'npm.cmd run check',
        'cd x && npm run check',
        'git status; npm run check',
        'git status\nnpm run check',
        'npm run check | tail -20',
        'npm run check 2>&1',
        'npm run check > out.log 2>&1',
        'npm run check --',
        'npm run "check"',
        'CI=1 npm run check',
        'env CI=1 npm run check',
        'timeout 600 npm run check',
        'time npm run check',
        '(cd x && npm run check)',
        '{ npm run check; }',
        'bash -c "cd x && npm run check"',
        "sh -lc 'npm run check'",
        'if true; then npm run check; fi',
        'node scripts/check.mjs',
        'npm run \\\n  check',
    ]) {
        assert.equal(blocked(command), true, command);
    }
    for (const command of [
        'Set-Location C:\\repo; npm run check',
        '& npm run check',
        '& "C:\\Program Files\\nodejs\\npm.cmd" run check',
        '$env:CI = "1"; npm run check',
        'pwsh -NoProfile -Command "npm run check"',
        'cmd /c npm run check',
        '$out = npm run check',
        'npm run `\n  check',
    ]) {
        assert.equal(blocked(command, 'PowerShell'), true, command);
    }
});

test('allows text that only mentions the full check', () => {
    for (const command of [
        'git commit -m "Run npm run check in the background"',
        "git commit -m 'docs: a && npm run check'",
        'git commit -m "say \\"a; npm run check\\" now"',
        "git commit -F - <<'EOF'\nSubject\n\nnpm run check\nEOF",
        'cat > notes.md <<EOF\nnpm run check\nEOF\necho done',
        'git commit -m "$(cat <<\'EOF\'\nSay "a"\nnpm run check\nEOF\n)"',
        'grep -rn "npm run check" docs',
        'echo npm run check',
        'rg npm\\ run\\ check',
        'ls # npm run check',
    ]) {
        assert.equal(blocked(command), false, command);
    }
    for (const command of [
        "git commit -m @'\nSubject\n\nnpm run check\n'@",
        'git commit -m "say `"a; npm run check`" now"',
        'Select-String -Pattern "npm run check" -Path docs\\*.md',
        "Write-Output 'npm run check'",
    ]) {
        assert.equal(blocked(command, 'PowerShell'), false, command);
    }
});
