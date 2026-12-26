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
        'npm run check>out.log 2>&1',
        'npm run check &> out.log',
        'npm run check > >(tee out.log)',
        'timeout -k 5 600 npm run check',
        'timeout --foreground 600 npm run check',
        'timeout --signal=KILL 600 npm run check',
        'env -u CI npm run check',
        'env -i CI=1 npm run check',
        'nice npm run check',
        'nice -n 5 npm run check',
        'until npm run check; do :; done',
        'while ! npm run check; do :; done',
        'out=$(npm run check)',
        'out=`npm run check`',
        'echo "result: $(npm run check)"',
        'eval "npm run check"',
        'case x in x) npm run check;; esac',
        'f() { npm run check; }; f',
        'echo $((1 << 2))\nnpm run check',
        'names=(a b); npm run check',
        "# don't skip\nnpm run check",
        "cat <<'END-DOC'\ntext\nEND-DOC\nnpm run check",
        'cat <<A <<B\na\nA\nb\nB\nnpm run check',
        'cat <<< "text"\nnpm run check',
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
        'npm ci; if ($?) { npm run check }',
        'if ($LASTEXITCODE -eq 0) { npm run check }',
        'try { npm run check } finally { }',
        'npm run check *> out.log',
        'npm run check *>&1 | Tee-Object x.log',
        '$out = (npm run check)',
        '$out=npm run check',
        'Write-Output "result: $(npm run check)"',
        "# don't skip\nnpm run check",
        "<# don't skip #> npm run check",
        "Write-Output 'it''s'; npm run check",
        'Set-Location C:\\repo\\; npm run check',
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
        'ls # x; npm run check',
        "npm run check:quick # don't run the full one\ngit commit -m 'Subject\n\nnpm run check\n'",
        "cat > a.md <<'END-DOC'\nnpm run check\nEND-DOC\necho done",
        'cat <<A <<-B\nnpm run check\nA\nnpm run check\n\tB\necho done',
        'npm run check --help',
        'npm run check -h',
        "echo it\\'s; git commit -m 'a; npm run check'",
        'grep "C:\\\\" f; git commit -m "a; npm run check"',
        "echo $'it\\'s; npm run check'",
        'names=(npm run check)',
        'npm run check -- $(cat names)',
    ]) {
        assert.equal(blocked(command), false, command);
    }
    for (const command of [
        "git commit -m @'\nSubject\n\nnpm run check\n'@",
        'git commit -m "say `"a; npm run check`" now"',
        'Select-String -Pattern "npm run check" -Path docs\\*.md',
        "Write-Output 'npm run check'",
        'ls # x; npm run check',
        "npm run check:quick # don't run the full one\ngit commit -m 'Subject\n\nnpm run check\n'",
        "<#\nIt's slow:\nnpm run check\n#>\nls",
        'npm run check --help',
        "Write-Output 'it''s; npm run check'",
        'git commit -m "say ""a; npm run check"" now"',
        'npm run check -- (Get-Content names)',
    ]) {
        assert.equal(blocked(command, 'PowerShell'), false, command);
    }
});
