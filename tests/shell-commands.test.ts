import assert from 'node:assert/strict';
import { test } from 'node:test';

const { shellCommands } = (await import(
    new URL('../scripts/shell-commands.mjs', import.meta.url).href
)) as typeof import('../scripts/shell-commands.mjs');

/** Whether `npm run check` is one of the commands that `text` runs. */
const runsCheck = (text: string, tool = 'Bash') =>
    shellCommands(text, tool).some(
        ({ words }) => words.join(' ') === 'npm run check',
    );

test('finds a command among the others that the text runs', () => {
    for (const command of [
        'cd x && npm run check',
        'git status; npm run check',
        'git status\nnpm run check',
        'npm run check | tail -20',
        'npm run check 2>&1',
        'npm run check > out.log 2>&1',
        'npm run "check"',
        '(cd x && npm run check)',
        '{ npm run check; }',
        'if true; then npm run check; fi',
        'npm run \\\n  check',
        'npm run check>out.log 2>&1',
        'npm run check &> out.log',
        'npm run check > >(tee out.log)',
        'until npm run check; do :; done',
        'while ! npm run check; do :; done',
        'out=$(npm run check)',
        'out=`npm run check`',
        'echo "result: $(npm run check)"',
        'f() { npm run check; }; f',
        'echo $((1 << 2))\nnpm run check',
        'names=(a b); npm run check',
        "# don't skip\nnpm run check",
        "cat <<'END-DOC'\ntext\nEND-DOC\nnpm run check",
        'cat <<A <<B\na\nA\nb\nB\nnpm run check',
        'cat <<< "text"\nnpm run check',
    ]) {
        assert.equal(runsCheck(command), true, command);
    }
    for (const command of [
        'Set-Location C:\\repo; npm run check',
        '& npm run check',
        'npm run `\n  check',
        'npm ci; if ($?) { npm run check }',
        'if ($LASTEXITCODE -eq 0) { npm run check }',
        'try { npm run check } finally { }',
        'npm run check *> out.log',
        'npm run check *>&1 | Tee-Object x.log',
        '$out = (npm run check)',
        'Write-Output "result: $(npm run check)"',
        "# don't skip\nnpm run check",
        "<# don't skip #> npm run check",
        "Write-Output 'it''s'; npm run check",
        'Set-Location C:\\repo\\; npm run check',
    ]) {
        assert.equal(runsCheck(command, 'PowerShell'), true, command);
    }
});

test('does not take text that only mentions a command for one', () => {
    for (const command of [
        'git commit -m "Run npm run check in the background"',
        "git commit -m 'docs: a && npm run check'",
        'git commit -m "say \\"a; npm run check\\" now"',
        "git commit -F - <<'EOF'\nSubject\n\nnpm run check\nEOF",
        'cat > notes.md <<EOF\nnpm run check\nEOF\necho done',
        'git commit -m "$(cat <<\'EOF\'\nSay "a"\nnpm run check\nEOF\n)"',
        'echo npm run check',
        'rg npm\\ run\\ check',
        'ls # npm run check',
        'ls # x; npm run check',
        "ls # don't run it\ngit commit -m 'Subject\n\nnpm run check\n'",
        "cat > a.md <<'END-DOC'\nnpm run check\nEND-DOC\necho done",
        'cat <<A <<-B\nnpm run check\nA\nnpm run check\n\tB\necho done',
        "echo it\\'s; git commit -m 'a; npm run check'",
        'grep "C:\\\\" f; git commit -m "a; npm run check"',
        "echo $'it\\'s; npm run check'",
        'names=(npm run check)',
    ]) {
        assert.equal(runsCheck(command), false, command);
    }
    for (const command of [
        "git commit -m @'\nSubject\n\nnpm run check\n'@",
        'git commit -m "say `"a; npm run check`" now"',
        'Select-String -Pattern "npm run check" -Path docs\\*.md',
        "Write-Output 'npm run check'",
        'ls # x; npm run check',
        "ls # don't run it\ngit commit -m 'Subject\n\nnpm run check\n'",
        "<#\nIt's slow:\nnpm run check\n#>\nls",
        "Write-Output 'it''s; npm run check'",
        'git commit -m "say ""a; npm run check"" now"',
    ]) {
        assert.equal(runsCheck(command, 'PowerShell'), false, command);
    }
});

test('gives a piped or background group a scope of its own in Bash', () => {
    /** Whether the first `cd` shares its scope with the last command. */
    const shared = (text: string, tool = 'Bash') => {
        const commands = shellCommands(text, tool);
        const moved = commands.find(({ words }) => words[0] === 'cd');
        return moved?.scope === commands.at(-1)?.scope;
    };
    for (const text of [
        '{ cd a && ls; } | tail; pwd',
        '{ cd a; } 2>&1 | tail; pwd',
        '{ cd a; } |& tail; pwd',
        'for d in a b; do cd $d; ls; done | tail; pwd',
        'for d in a b; do cd $d; { ls; }; done 2>/dev/null | tail; pwd',
        'cd a && npm run demo & pwd',
        'cd a && npm run demo > log 2>&1 &\npwd',
        '{ cd a; ls; } & pwd',
        'cd a &&\n  npm run demo & pwd',
        'cd a && (ls) &&\n  npm run demo & pwd',
        'cd a && (ls) |\n  tail & pwd',
        '{ cd a && (ls)\nls; } & pwd',
    ])
        assert.equal(shared(text), false, text);
    for (const text of [
        'cd a && ls | tail; pwd',
        'cd a && (ls)\nnpm run demo & pwd',
        'cd a && ( ls ) # note\n(npm run demo) & pwd',
        'cd a && (ls) > log\nnpm run demo & pwd',
        'cd a; npm run demo & pwd',
        'cd a\nnpm run demo & pwd',
        '{ cd a; }; ls | tail; pwd',
        '{ cd a; } || ls | tail; pwd',
        'for d in a b; do cd $d; done; ls | tail; pwd',
        "cd a && awk '{ print }' | tail; pwd",
    ])
        assert.equal(shared(text), true, text);
    assert.equal(shared('& { cd a } | tail; pwd', 'PowerShell'), true);

    // A subshell in the group starts from the group's folder.
    const [moved, inner] = shellCommands('{ cd a; (ls); } | tail');
    assert.ok(moved && inner);
    assert.equal(inner.scope.parent, moved.scope);
});
