// The commit-msg hook: a commit that changes an epic's folder has that epic's
// number in its subject, alone, with a ticket, or in a list of epics.
// `.githooks/commit-msg` runs it from the root of the checkout, with the
// variables Git sets for the commit.
import { execFileSync, spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const EPIC_FOLDER = /^docs\/epics\/(\d+)-[^/]*\//u;
const TICKET = /^(\d+)\/\d+: \S/u;
// One epic, or a list of epics and ranges of them, such as `21-22, 24: `.
const EPICS = /^(\d+(?:-\d+)?(?:, \d+(?:-\d+)?)*): \S/u;
// What Git puts before the subject of another commit.
const GIT_PREFIX = /^(?:(?:fixup|squash|amend)! |(?:Revert|Reapply) ")/u;

/**
 * Whether the subject starts with the number of `epic`.
 *
 * @param {string} subject
 * @param {string} epic
 */
function names(subject, epic) {
    if (TICKET.exec(subject)?.[1] === epic) return true;
    const items = EPICS.exec(subject)?.[1]?.split(', ') ?? [];
    return items.some((item) => {
        const [first, last] = item.split('-');
        if (last === undefined) return first === epic;
        return Number(first) <= Number(epic) && Number(epic) <= Number(last);
    });
}

/**
 * @param {string} message the commit message, without comment lines
 * @param {string[]} files the changed files, relative to the root
 * @returns {string | undefined} why the commit is refused
 */
export function checkSubject(message, files) {
    const epics = [
        ...new Set(files.flatMap((file) => EPIC_FOLDER.exec(file)?.[1] ?? [])),
    ].toSorted();
    if (epics.length === 0) return undefined;
    let subject = message.trimStart().split('\n')[0] ?? '';
    while (GIT_PREFIX.test(subject)) subject = subject.replace(GIT_PREFIX, '');
    if (epics.some((epic) => names(subject, epic))) return undefined;
    const forms = epics.map((epic) => `"${epic}: " or "${epic}/MM: "`);
    return `Commit refused: it changes the folder of epic ${epics.join(', ')}, so its subject must start with ${forms.join(', or ')} (MM is the ticket), or with a list that has a changed epic, like "28, 30: " or "21-22, 24: ". Your own epic can be listed too, such as "40, 12: ".`;
}

/** @param {string} messageFile */
function main(messageFile) {
    // Git writes MERGE_HEAD before this hook for every merge commit.
    const merge = spawnSync(
        'git',
        ['rev-parse', '--quiet', '--verify', 'MERGE_HEAD'],
        { stdio: 'ignore', windowsHide: true },
    );
    if (merge.status === 0) return;
    // Without renames, a file moved out of an epic's folder is listed there too.
    const files = execFileSync(
        'git',
        ['diff', '--cached', '--name-only', '--no-renames', '-z'],
        { encoding: 'utf8', windowsHide: true },
    ).split('\0');
    const message = execFileSync('git', ['stripspace', '--strip-comments'], {
        input: readFileSync(messageFile),
        encoding: 'utf8',
        windowsHide: true,
    });
    const refusal = checkSubject(message, files);
    if (refusal === undefined) return;
    console.error(refusal);
    process.exitCode = 1;
}

if (import.meta.main) main(process.argv[2] ?? '');
