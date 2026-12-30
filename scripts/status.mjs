// Usage:
//   npm run status -- 12/03 resolved   set a ticket's status everywhere
//   npm run status -- 12/03 resolved --note '<text>'
//                                      and record its decision in the epic's
//                                      map, replacing an earlier one; in single
//                                      quotes, because in double quotes Bash
//                                      runs backticks and expands $
//   npm run status -- 14 claimed       set an epic's status everywhere;
//                                      resolved also adds the follow-up rows
//                                      of its open tickets
//   npm run status -- --add-epic 33 --after 31 --blocked-by 30,31
//                                      add an epic's row to the epic map after
//                                      another; no --blocked-by: no blockers
//   npm run status -- 33 --blocked-by 31
//                                      set an epic's blockers, or none
//   npm run status -- --list needs-triage needs-info
//                                      list the specs and tickets with one of
//                                      these statuses, in epic map order
//   npm run status -- --sync           set every map's statuses and the Open
//                                      follow-ups table from the spec and
//                                      ticket files, as after a map conflict
//   npm run status -- --check          fail when the same status differs, or
//                                      an epic with an integration branch is
//                                      not claimed on main
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';

import {
    addEpic,
    findMismatches,
    findUnclaimedEpics,
    listByStatus,
    setBlockers,
    setStatus,
    setStatusWithNote,
    syncMaps,
    validStatuses,
} from './epic-status.mjs';

const root = 'docs/epics';

function git(...args) {
    return execFileSync('git', args, {
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'ignore'],
        windowsHide: true,
    });
}

// Reads the epic map as it is on `main`, whichever branch is checked out. On
// `main` itself that is the working tree, so that the pre-commit hook accepts
// the commit that claims an epic.
// Without Git, a repository or a `main` branch (a shallow CI checkout) there is
// nothing to compare, so nothing is reported.
function unclaimedEpics() {
    try {
        const mainMap =
            git('branch', '--show-current').trim() === 'main'
                ? readFileSync(`${root}/map.md`, 'utf8')
                : git('show', `refs/heads/main:./${root}/map.md`);
        const branches = git(
            'for-each-ref',
            '--format=%(refname:lstrip=2)',
            'refs/heads/integration/',
        );
        return findUnclaimedEpics(mainMap, branches.split('\n'));
    } catch {
        return [];
    }
}

const usage = `Usage: npm run status -- <one of>
  NN/MM <status>
  NN/MM resolved --note '<text>'
      (single quotes: in double quotes Bash runs backticks and expands $;
      write an apostrophe as '\\'' in Bash, '' in PowerShell)
  NN <status>
  NN --blocked-by <NN,NN | none>
  --add-epic NN --after NN [--blocked-by <NN,NN | none>]
  --list <status>...
  --sync
  --check
Statuses: ${validStatuses.join(', ')}`;

function check() {
    const problems = [...findMismatches(root), ...unclaimedEpics()];
    for (const problem of problems) console.error(problem);
    if (problems.length === 0) console.log('Statuses are consistent.');
    else process.exitCode = 1;
}

async function sync() {
    const { changes, notes } = await syncMaps(root);
    for (const change of changes) console.log(change);
    for (const note of notes) console.warn(`warning: ${note}`);
    if (changes.length === 0) console.log('The maps match their files.');
}

function list(statuses) {
    for (const { number, status, title, path } of listByStatus(root, statuses))
        console.log(
            [number, status, title, path.replaceAll('\\', '/')].join('  '),
        );
}

function printUpdated(paths) {
    for (const path of paths)
        console.log(`updated ${path.replaceAll('\\', '/')}`);
}

function blockerNumbers(text) {
    const numbers = text.split(/[\s,]+/u).filter(Boolean);
    if (numbers.length === 0)
        throw new Error('--blocked-by needs epic numbers, or none');
    return numbers.length === 1 && numbers[0] === 'none' ? [] : numbers;
}

async function run(args) {
    const { values, positionals } = parseArgs({
        args,
        allowPositionals: true,
        options: {
            'add-epic': { type: 'string' },
            after: { type: 'string' },
            'blocked-by': { type: 'string' },
            check: { type: 'boolean' },
            list: { type: 'boolean' },
            note: { type: 'string' },
            sync: { type: 'boolean' },
        },
    });
    const blockedBy = values['blocked-by'];
    // The options given and the number of other arguments name the command.
    const command = [...Object.keys(values).sort(), positionals.length].join(
        ' ',
    );
    if (values.list && Object.keys(values).length === 1) list(positionals);
    else if (command === 'check 0') check();
    else if (command === 'sync 0') await sync();
    else if (command === '2')
        printUpdated(
            await setStatus(root, positionals[0], positionals[1], console.warn),
        );
    else if (command === 'note 2')
        printUpdated(
            await setStatusWithNote(
                root,
                positionals[0],
                positionals[1],
                values.note,
                console.warn,
            ),
        );
    else if (command === 'blocked-by 1')
        printUpdated(
            await setBlockers(root, positionals[0], blockerNumbers(blockedBy)),
        );
    else if (
        command === 'add-epic after 0' ||
        command === 'add-epic after blocked-by 0'
    )
        printUpdated(
            await addEpic(root, values['add-epic'], {
                after: values.after,
                blockedBy: blockerNumbers(blockedBy ?? 'none'),
            }),
        );
    else throw new Error(usage);
}

try {
    await run(process.argv.slice(2));
} catch (error) {
    console.error(error.message);
    process.exitCode = 2;
}
