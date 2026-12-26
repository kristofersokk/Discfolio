// Usage:
//   npm run status -- 12/03 resolved   set a ticket's status everywhere
//   npm run status -- 14 claimed       set an epic's status everywhere
//   npm run status -- --sync           set every map's statuses and the Open
//                                      follow-ups table from the spec and
//                                      ticket files, as after a map conflict
//   npm run status -- --check          fail when the same status differs, or
//                                      an epic with an integration branch is
//                                      not claimed on main
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

import {
    findMismatches,
    findUnclaimedEpics,
    setStatus,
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

const args = process.argv.slice(2);

if (args[0] === '--check') {
    const problems = [...findMismatches(root), ...unclaimedEpics()];
    for (const problem of problems) console.error(problem);
    if (problems.length === 0) console.log('Statuses are consistent.');
    process.exit(problems.length === 0 ? 0 : 1);
}
if (args[0] === '--sync' && args.length === 1) {
    try {
        const { changes, notes } = await syncMaps(root);
        for (const change of changes) console.log(change);
        for (const note of notes) console.warn(`warning: ${note}`);
        if (changes.length === 0) console.log('The maps match their files.');
        process.exit(0);
    } catch (error) {
        console.error(error.message);
        process.exit(2);
    }
}
if (args.length !== 2) {
    console.error(
        'Usage: npm run status -- NN/MM <status> | NN <status> | --sync | --check',
    );
    console.error(`Statuses: ${validStatuses.join(', ')}`);
    process.exit(2);
}
try {
    for (const path of setStatus(root, args[0], args[1], console.warn))
        console.log(`updated ${path.replaceAll('\\', '/')}`);
} catch (error) {
    console.error(error.message);
    process.exit(2);
}
